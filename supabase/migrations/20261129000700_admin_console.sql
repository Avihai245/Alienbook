-- Alienbook admin console — RBAC-enforced staff API for /admin
-- Every public admin_* function is SECURITY DEFINER with an empty search_path. It first calls
-- private.admin_require(<roles>), which uses private.is_staff(<roles>) (role check + aal2/MFA
-- while app_settings.security.require_staff_mfa = true), then validates its inputs, and writes
-- public.admin_audit_log for every mutation and for sensitive reads (revealing an email address,
-- searching accounts by email). Nothing here reads direct-message content: messages are E2EE
-- ciphertext and no function selects messages.ciphertext / nonce / media columns.
--
-- Role matrix (enforced here; the UI only mirrors it):
--   super_admin  everything: grant/revoke roles (never the last super_admin), hard-delete users,
--                security.* settings
--   admin        everything except role management, hard delete and security.* settings; may ban
--   moderator    reports, appeals, content + community moderation, suspend (not ban, not delete)
--   support      read users (email is revealed on request and audited), reports, content and
--                communities; add notes; no destructive actions
--   analyst      dashboard, automation health and demo statistics only — no PII
-- Staff accounts can only be suspended/banned/edited by a super_admin; super_admins never (revoke
-- the role first). The daily demo automation (direct DB writes as postgres) is not touched.
-- Rollback: supabase/rollback/20261129000700_admin_console.down.sql

-- ───────────────────── audit log: keep it append-only ─────────────────────
-- The only change ever allowed is the foreign key's ON DELETE SET NULL of actor_id when the
-- acting account is deleted (fired from the FK trigger, so pg_trigger_depth() > 1). Without this,
-- deleting any account that ever wrote an audit row (incl. delete_my_account) failed.
-- private.admin_audit stores the actor's handle in details so rows stay attributable.
create or replace function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and pg_trigger_depth() > 1
     and old.actor_id is not null and new.actor_id is null
     and (to_jsonb(new) - 'actor_id') = (to_jsonb(old) - 'actor_id') then
    return new;
  end if;
  raise exception 'the audit log is append-only' using errcode = '42501';
end $$;

-- ───────────── defence in depth: staff tables are written by RPCs only ─────────────
-- RLS already has no write policies on these; remove the table privileges as well.
revoke insert, update, delete on public.user_roles from anon, authenticated;
revoke insert, update, delete on public.app_settings from anon, authenticated;
revoke insert, update, delete on public.moderation_actions from anon, authenticated;
revoke insert, update, delete on public.moderation_appeals from anon, authenticated;

-- ───────────────────────────── staff notes ─────────────────────────────
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('profile','report','transmission','community','appeal')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  author_id uuid references public.profiles(id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists idx_admin_notes_target on public.admin_notes (target_type, target_id, created_at desc);
alter table public.admin_notes enable row level security;            -- read/write through admin RPCs only
revoke all on public.admin_notes from anon, authenticated;

create index if not exists idx_reports_owner_status on public.reports (target_owner_id, status);
create index if not exists idx_moderation_appeals_status on public.moderation_appeals (status, created_at);
create index if not exists idx_client_events_kind_created on public.client_events (kind, created_at desc);
create index if not exists idx_follows_inserted on public.follows (inserted_at desc);
create index if not exists idx_admin_audit_action on public.admin_audit_log (action, created_at desc);

-- ─────────────────────────────── helpers ───────────────────────────────
create or replace function private.try_uuid(_t text) returns uuid
language sql immutable set search_path = '' as $$
  select case when _t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then _t::uuid end;
$$;

create or replace function private.like_escape(_s text) returns text
language sql immutable set search_path = '' as $$
  select replace(replace(replace(coalesce(_s, ''), '\', '\\'), '%', '\%'), '_', '\_');
$$;

-- Staff roles of a being, highest first. Legacy profiles.is_admin counts as admin.
create or replace function private.staff_roles(_uid uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array(
    select x.r from (
      select r.role::text as r from public.user_roles r
       where r.user_id = _uid and r.role::text in ('super_admin','admin','moderator','support','analyst')
      union
      select 'admin' from public.profiles p where p.id = _uid and p.is_admin
    ) x
    order by array_position(array['super_admin','admin','moderator','support','analyst'], x.r)
  ), '{}'::text[]);
$$;

-- Gate for every admin RPC. Returns the caller's id or raises 42501.
create or replace function private.admin_require(_roles text[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if private.is_staff(_roles) then return v; end if;
  if v is not null and private.has_role(v, _roles) then
    raise exception 'mfa_required: verify your second factor (aal2) to use staff tools' using errcode = '42501';
  end if;
  raise exception 'permission denied: this needs a staff role' using errcode = '42501';
end $$;

create or replace function private.admin_audit(_action text, _target_type text, _target_id text,
                                               _details jsonb default '{}'::jsonb, _result text default 'ok') returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log (actor_id, actor_roles, action, target_type, target_id, details, result)
  values ((select auth.uid()), private.staff_roles((select auth.uid())), _action, _target_type, _target_id,
          coalesce(_details, '{}'::jsonb) || jsonb_build_object('actor_handle', private.handle_of((select auth.uid())),
                                                                 'aal', (select auth.jwt()) ->> 'aal'),
          coalesce(_result, 'ok'));
$$;

create or replace function private.effective_status(_status text, _until timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when _status = 'suspended' and _until is not null and _until < now() then 'active' else _status end;
$$;

create or replace function private.user_type_match(_demo boolean, _test boolean, _type text) returns boolean
language sql immutable set search_path = '' as $$
  select case _type
    when 'real' then not coalesce(_demo, false) and not coalesce(_test, false)
    when 'demo' then coalesce(_demo, false)
    when 'test' then coalesce(_test, false) and not coalesce(_demo, false)
    else true end;
$$;

create or replace function private.admin_reason(_r text, _required boolean) returns text
language plpgsql immutable set search_path = '' as $$
declare r text := nullif(btrim(coalesce(_r, '')), '');
begin
  if _required and (r is null or char_length(r) < 3) then
    raise exception 'add a reason (at least 3 characters)' using errcode = '22023';
  end if;
  if r is not null and char_length(r) > 500 then
    raise exception 'reasons are limited to 500 characters' using errcode = '22001';
  end if;
  return r;
end $$;

-- Minimal profile card for staff views (no email, no wallet).
create or replace function private.admin_profile_mini(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
           'species', p.species, 'aura_color', p.aura_color, 'is_demo', p.is_demo, 'is_test', p.is_test,
           'account_status', private.effective_status(p.account_status, p.suspended_until))
    from public.profiles p where p.id = _id;
$$;

create or replace function private.admin_note_list(_type text, _id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'created_at', n.created_at,
                                               'author', private.admin_profile_mini(n.author_id)) order by n.created_at desc), '[]'::jsonb)
    from public.admin_notes n where n.target_type = _type and n.target_id = _id;
$$;

create or replace function private.admin_actions_for(_type text, _ids text[], _limit integer default 40) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]'::jsonb) from (
    select m.created_at, jsonb_build_object('id', m.id, 'action', m.action, 'reason', m.reason, 'target_type', m.target_type,
             'target_id', m.target_id, 'report_id', m.report_id, 'metadata', m.metadata, 'created_at', m.created_at,
             'actor', case when m.actor_id is null then null else private.admin_profile_mini(m.actor_id) end) as j
      from public.moderation_actions m
     where m.target_type = _type and m.target_id = any(_ids)
     order by m.created_at desc limit _limit) x;
$$;

-- What a report points at, without ever exposing message content.
create or replace function private.admin_report_target(_type text, _id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.try_uuid(_id); r jsonb;
begin
  if _type in ('transmission', 'comment') then
    select jsonb_build_object('kind', 'transmission', 'id', t.id, 'excerpt', left(t.content, 280),
             'media_count', coalesce(array_length(t.media_urls, 1), 0), 'author', private.admin_profile_mini(t.author_id),
             'moderation_state', t.moderation_state, 'deleted', t.deleted_at is not null, 'parent_id', t.parent_id,
             'root_id', t.root_id, 'community_id', t.community_id, 'created_at', t.created_at)
      into r from public.transmissions t where t.id = u;
  elsif _type = 'profile' then
    select private.admin_profile_mini(p.id) || jsonb_build_object('kind', 'profile') into r from public.profiles p where p.id = u;
  elsif _type = 'community' then
    select jsonb_build_object('kind', 'community', 'id', c.id, 'slug', c.slug, 'name', c.name, 'status', c.status,
             'visibility', c.visibility, 'owner', private.admin_profile_mini(c.owner_id))
      into r from public.communities c where c.id = u;
  elsif _type = 'message' then
    -- End-to-end encrypted: staff see who sent it and when, never the content.
    select jsonb_build_object('kind', 'message', 'encrypted', true, 'sender', private.admin_profile_mini(m.sender_id), 'created_at', m.created_at)
      into r from public.messages m where m.id = u;
  elsif _type = 'channel' then
    select jsonb_build_object('kind', 'channel', 'id', c.id, 'title', c.title) into r from public.channels c where c.id = u;
  end if;
  return coalesce(r, jsonb_build_object('kind', _type, 'id', _id, 'missing', true));
end $$;

-- The account a report is about (author, profile, community owner or message sender).
create or replace function private.admin_report_subject(_rep public.reports) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(_rep.target_owner_id, case _rep.target_type
    when 'profile' then (select p.id from public.profiles p where p.id = private.try_uuid(_rep.target_id))
    when 'transmission' then (select t.author_id from public.transmissions t where t.id = private.try_uuid(_rep.target_id))
    when 'comment' then (select t.author_id from public.transmissions t where t.id = private.try_uuid(_rep.target_id))
    when 'community' then (select c.owner_id from public.communities c where c.id = private.try_uuid(_rep.target_id))
    when 'message' then (select m.sender_id from public.messages m where m.id = private.try_uuid(_rep.target_id))
  end);
$$;

create or replace function private.admin_content_json(t public.transmissions) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'author', private.admin_profile_mini(t.author_id), 'author_id', t.author_id,
    'content', t.content, 'media_urls', to_jsonb(coalesce(t.media_urls, '{}'::text[])), 'link_url', t.link_url,
    'post_type', t.post_type, 'parent_id', t.parent_id, 'root_id', t.root_id, 'visibility', t.visibility,
    'frequency_tag', t.frequency_tag,
    'community', (select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'status', c.status)
                    from public.communities c where c.id = t.community_id),
    'created_at', t.created_at, 'inserted_at', t.inserted_at, 'edited_at', t.edited_at, 'edit_count', t.edit_count,
    'deleted_at', t.deleted_at, 'pinned', t.pinned, 'is_burst', t.is_burst, 'expires_at', t.expires_at,
    'moderation_state', t.moderation_state, 'moderated_at', t.moderated_at,
    'moderated_by', private.handle_of(t.moderated_by), 'moderation_reason', t.moderation_reason,
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count,
                                 'codex', t.codex_count, 'replies', t.reply_count, 'dissonance', t.dissonance_count),
    'open_reports', (select count(*) from public.reports r where r.target_type in ('transmission','comment')
                       and r.target_id = t.id::text and r.status in ('open','reviewing')));
$$;

-- Applies an account status change (suspend / ban / restore) for the calling staff member.
create or replace function private.admin_apply_account(_target uuid, _status text, _days integer, _reason text,
                                                       _report uuid default null, _notify boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); prev record; until timestamptz; act text; txt text; aid uuid;
begin
  select p.id, p.account_status, p.suspended_until into prev from public.profiles p where p.id = _target for update;
  if prev.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if _target = v then raise exception 'you cannot change your own account status' using errcode = '42501'; end if;
  if private.has_role(_target, array['super_admin']) then
    raise exception 'super admin accounts cannot be suspended or banned — revoke the role first' using errcode = '42501';
  end if;
  if cardinality(private.staff_roles(_target)) > 0 and not private.has_role(v, array['super_admin']) then
    raise exception 'only a super admin can change the status of a staff account' using errcode = '42501';
  end if;
  if _status = 'suspended' then
    if _days is null or _days < 1 or _days > 365 then raise exception 'suspensions last 1 to 365 days' using errcode = '22023'; end if;
    until := now() + make_interval(days => _days);
    act := 'suspend';
    update public.profiles set account_status = 'suspended', suspended_until = until, status_reason = _reason where id = _target;
    update auth.users set banned_until = until where id = _target;
    delete from auth.sessions where user_id = _target;            -- refresh tokens cascade; access tokens expire within the JWT lifetime
    txt := 'suspended your account until ' || to_char(until at time zone 'UTC', 'Mon FMDD, YYYY HH24:MI') || ' UTC.';
  elsif _status = 'banned' then
    act := 'ban';
    update public.profiles set account_status = 'banned', suspended_until = null, status_reason = _reason where id = _target;
    update auth.users set banned_until = now() + interval '100 years' where id = _target;
    delete from auth.sessions where user_id = _target;
    txt := 'banned your account.';
  elsif _status = 'active' then
    act := 'restore';
    update public.profiles set account_status = 'active', suspended_until = null, status_reason = null where id = _target;
    update auth.users set banned_until = null where id = _target;
    txt := 'restored your account.';
  else
    raise exception 'unknown account status' using errcode = '22023';
  end if;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, report_id, metadata)
  values (v, 'profile', _target::text, act, _reason, _report,
          jsonb_build_object('previous_status', prev.account_status, 'previous_until', prev.suspended_until, 'until', until, 'days', _days))
  returning id into aid;
  if _notify then
    perform private.notify(_target, null, 'system', 'profile', _target,
      jsonb_build_object('event', 'account_' || act, 'text', txt || coalesce(' Reason: ' || _reason, '')), null);
  end if;
  return aid;
end $$;

-- Applies a moderation action to a transmission for the calling staff member.
create or replace function private.admin_apply_content(_tid uuid, _action text, _reason text,
                                                       _report uuid default null, _notify boolean default true) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t record; aid uuid; txt text;
begin
  select x.id, x.author_id, x.parent_id, x.moderation_state, x.pinned, x.deleted_at into t
    from public.transmissions x where x.id = _tid for update;
  if t.id is null then raise exception 'transmission not found' using errcode = 'P0002'; end if;
  case _action
    when 'hide' then
      update public.transmissions set moderation_state = 'hidden', moderated_at = now(), moderated_by = v, moderation_reason = _reason where id = _tid;
      txt := 'hid one of your transmissions while it is reviewed.';
    when 'remove' then
      update public.transmissions set moderation_state = 'removed', pinned = false, moderated_at = now(), moderated_by = v, moderation_reason = _reason where id = _tid;
      txt := 'removed one of your transmissions for breaking the community rules.';
    when 'restore' then
      update public.transmissions set moderation_state = 'visible', moderated_at = now(), moderated_by = v, moderation_reason = _reason where id = _tid;
      txt := 'restored your transmission.';
    when 'pin' then
      if t.parent_id is not null then raise exception 'only top-level transmissions can be pinned' using errcode = '22023'; end if;
      if t.deleted_at is not null or t.moderation_state <> 'visible' then raise exception 'only visible transmissions can be pinned' using errcode = '22023'; end if;
      update public.transmissions set pinned = true, moderated_at = now(), moderated_by = v where id = _tid;
      txt := 'pinned your transmission to the top of your profile.';
    when 'unpin' then
      update public.transmissions set pinned = false, moderated_at = now(), moderated_by = v where id = _tid;
      txt := 'unpinned your transmission.';
    else
      raise exception 'unknown content action' using errcode = '22023';
  end case;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, report_id, metadata)
  values (v, 'transmission', _tid::text, _action, _reason, _report,
          jsonb_build_object('previous_state', t.moderation_state, 'previous_pinned', t.pinned))
  returning id into aid;
  if _notify then
    perform private.notify(t.author_id, null, 'system', 'transmission', _tid,
      jsonb_build_object('event', 'content_' || _action, 'transmission_id', _tid,
                         'text', txt || coalesce(' Reason: ' || _reason, '')
                                 || case when _action in ('hide', 'remove') then ' You can appeal this decision.' else '' end), null);
  end if;
  return aid;
end $$;

-- ─────────────────────────────── session ───────────────────────────────
-- The access gate: staff only (any role). It does NOT require aal2, so the console can tell an
-- aal1 staff session to complete MFA. It returns only the caller's own roles.
create or replace function public.admin_session() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); roles text[] := private.staff_roles((select auth.uid()));
begin
  if v is null or cardinality(roles) = 0 then
    raise exception 'permission denied: this needs a staff role' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'user_id', v, 'handle', private.handle_of(v), 'roles', to_jsonb(roles),
    'aal', coalesce((select auth.jwt()) ->> 'aal', 'aal1'),
    'mfa_required', private.setting_bool('security.require_staff_mfa', true),
    'mfa_ok', private.mfa_ok(),
    'permissions', jsonb_build_object(
      'dashboard', true,
      'users', roles && array['super_admin','admin','moderator','support'],
      'emails', roles && array['super_admin','admin','support'],
      'notes', roles && array['super_admin','admin','moderator','support'],
      'content', roles && array['super_admin','admin','moderator','support'],
      'reports', roles && array['super_admin','admin','moderator','support'],
      'communities', roles && array['super_admin','admin','moderator','support'],
      'moderate', roles && array['super_admin','admin','moderator'],
      'suspend', roles && array['super_admin','admin','moderator'],
      'ban', roles && array['super_admin','admin'],
      'mark_test', roles && array['super_admin','admin'],
      'set_rank', roles && array['super_admin','admin'],
      'transfer_community', roles && array['super_admin','admin'],
      'automation', roles && array['super_admin','admin','analyst'],
      'settings', roles && array['super_admin','admin'],
      'security_settings', 'super_admin' = any(roles),
      'audit', roles && array['super_admin','admin'],
      'roles', 'super_admin' = any(roles),
      'delete_users', 'super_admin' = any(roles)));
end $$;

-- ────────────────────────────── dashboard ──────────────────────────────
create or replace function public.admin_dashboard(_from date default null, _to date default null, _user_type text default 'real')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support','analyst']);
  today date := (now() at time zone 'utc')::date;
  d_to date := coalesce(_to, (now() at time zone 'utc')::date);
  d_from date;
  ut text := coalesce(_user_type, 'real');
  lo timestamptz; hi timestamptz; tracking date; ev_start timestamptz;
  totals jsonb; signups jsonb; activity jsonb; content jsonb; engagement jsonb; retention jsonb; reps jsonb; errors jsonb; vitals jsonb; events jsonb;
  active_users bigint; reactions_n bigint;
begin
  d_from := coalesce(_from, d_to - 29);
  if ut not in ('all', 'real', 'demo', 'test') then raise exception 'user type must be all, real, demo or test' using errcode = '22023'; end if;
  if d_from > d_to then raise exception 'the start date must be on or before the end date' using errcode = '22023'; end if;
  if d_to - d_from > 365 then raise exception 'choose a range of at most 366 days' using errcode = '22023'; end if;
  lo := d_from::timestamp at time zone 'utc';
  hi := (d_to + 1)::timestamp at time zone 'utc';
  select min(a.day) into tracking from public.user_activity_days a;
  select min(e.created_at) into ev_start from public.client_events e;

  select jsonb_build_object(
      'real_users', count(*) filter (where not p.is_demo and not p.is_test),
      'demo_profiles', count(*) filter (where p.is_demo),
      'test_accounts', count(*) filter (where p.is_test and not p.is_demo),
      'in_filter', count(*) filter (where private.user_type_match(p.is_demo, p.is_test, ut)),
      'suspended', count(*) filter (where private.user_type_match(p.is_demo, p.is_test, ut) and p.account_status = 'suspended'
                                     and (p.suspended_until is null or p.suspended_until > now())),
      'banned', count(*) filter (where private.user_type_match(p.is_demo, p.is_test, ut) and p.account_status = 'banned'),
      'deactivated', count(*) filter (where private.user_type_match(p.is_demo, p.is_test, ut) and p.account_status = 'deactivated'),
      'staff', (select count(*) from (select r.user_id from public.user_roles r where r.role::text in ('super_admin','admin','moderator','support','analyst')
                                       union select x.id from public.profiles x where x.is_admin) s))
    into totals from public.profiles p;

  select jsonb_build_object(
      'total', coalesce(sum(s.n), 0),
      'series', coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'n', coalesce(s.n, 0)) order by g.day), '[]'::jsonb))
    into signups
    from generate_series(d_from::timestamp, d_to::timestamp, interval '1 day') g(day)
    left join (select (p.created_at at time zone 'utc')::date as d, count(*) as n from public.profiles p
                where private.user_type_match(p.is_demo, p.is_test, ut) and p.created_at >= lo and p.created_at < hi group by 1) s
      on s.d = g.day::date;

  select count(distinct a.user_id) into active_users
    from public.user_activity_days a join public.profiles p on p.id = a.user_id
   where private.user_type_match(p.is_demo, p.is_test, ut) and a.day between d_from and d_to;

  select jsonb_build_object(
      'tracking_started', tracking,
      'tracked_for_type', ut <> 'demo',
      'active_in_range', case when tracking is null or ut = 'demo' then null else active_users end,
      'dau_series', coalesce(jsonb_agg(jsonb_build_object('day', g.day::date,
                       'n', case when tracking is null or g.day::date < tracking or g.day::date > today or ut = 'demo' then null else coalesce(a.n, 0) end)
                     order by g.day), '[]'::jsonb),
      'wau', case when tracking is null or ut = 'demo' then null else (select count(distinct x.user_id) from public.user_activity_days x join public.profiles p on p.id = x.user_id
                where private.user_type_match(p.is_demo, p.is_test, ut) and x.day between d_to - 6 and d_to) end,
      'mau', case when tracking is null or ut = 'demo' then null else (select count(distinct x.user_id) from public.user_activity_days x join public.profiles p on p.id = x.user_id
                where private.user_type_match(p.is_demo, p.is_test, ut) and x.day between d_to - 29 and d_to) end,
      'mau_partial', tracking is not null and tracking > d_to - 29)
    into activity
    from generate_series(d_from::timestamp, d_to::timestamp, interval '1 day') g(day)
    left join (select x.day, count(*) as n from public.user_activity_days x join public.profiles p on p.id = x.user_id
                where private.user_type_match(p.is_demo, p.is_test, ut) and x.day between d_from and d_to group by 1) a
      on a.day = g.day::date;

  -- Content split by who wrote it (author/actor is_demo / is_test), counted by insert time.
  with tx as (
    select t.parent_id is null as top, (t.inserted_at at time zone 'utc')::date as d,
           case when p.is_demo then 'demo' when p.is_test then 'test' else 'real' end as b
      from public.transmissions t join public.profiles p on p.id = t.author_id
     where t.inserted_at >= lo and t.inserted_at < hi
  ), rx as (
    select case when p.is_demo then 'demo' when p.is_test then 'test' else 'real' end as b
      from public.reactions r join public.profiles p on p.id = r.user_id
     where r.created_at >= lo and r.created_at < hi
  ), fx as (
    select case when p.is_demo then 'demo' when p.is_test then 'test' else 'real' end as b
      from public.follows f join public.profiles p on p.id = f.follower_id
     where f.inserted_at >= lo and f.inserted_at < hi
  )
  select jsonb_build_object(
      'posts', (select jsonb_build_object('real', count(*) filter (where b = 'real'), 'test', count(*) filter (where b = 'test'), 'demo', count(*) filter (where b = 'demo')) from tx where top),
      'replies', (select jsonb_build_object('real', count(*) filter (where b = 'real'), 'test', count(*) filter (where b = 'test'), 'demo', count(*) filter (where b = 'demo')) from tx where not top),
      'reactions', (select jsonb_build_object('real', count(*) filter (where b = 'real'), 'test', count(*) filter (where b = 'test'), 'demo', count(*) filter (where b = 'demo')) from rx),
      'follows', (select jsonb_build_object('real', count(*) filter (where b = 'real'), 'test', count(*) filter (where b = 'test'), 'demo', count(*) filter (where b = 'demo')) from fx),
      'series', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date,
                   'real', (select count(*) from tx where tx.d = g.day::date and tx.b = 'real'),
                   'test', (select count(*) from tx where tx.d = g.day::date and tx.b = 'test'),
                   'demo', (select count(*) from tx where tx.d = g.day::date and tx.b = 'demo')) order by g.day), '[]'::jsonb)
                   from generate_series(d_from::timestamp, d_to::timestamp, interval '1 day') g(day)))
    into content;

  select count(*) into reactions_n
    from public.reactions r join public.profiles p on p.id = r.user_id
   where private.user_type_match(p.is_demo, p.is_test, ut) and r.created_at >= lo and r.created_at < hi;
  engagement := jsonb_build_object(
    'reactions', reactions_n,
    'active_users', case when tracking is null or ut = 'demo' then null else active_users end,
    'reactions_per_active_user', case when tracking is null or ut = 'demo' or coalesce(active_users, 0) = 0 then null
                                      else round(reactions_n::numeric / active_users, 2) end);

  -- Classic Dn retention: signed up on day S (on/after tracking started), active again on day S+n.
  -- Only cohorts whose day S+n has fully elapsed (UTC) are counted.
  with cohort as (
    select p.id, (p.created_at at time zone 'utc')::date as sd from public.profiles p
     where tracking is not null and ut <> 'demo' and private.user_type_match(p.is_demo, p.is_test, ut)
       and (p.created_at at time zone 'utc')::date between greatest(d_from, tracking) and d_to
  )
  select jsonb_build_object(
      'd1', jsonb_build_object('cohort', count(*) filter (where c.sd + 1 < today),
                               'retained', count(*) filter (where c.sd + 1 < today and exists (select 1 from public.user_activity_days a where a.user_id = c.id and a.day = c.sd + 1))),
      'd7', jsonb_build_object('cohort', count(*) filter (where c.sd + 7 < today),
                               'retained', count(*) filter (where c.sd + 7 < today and exists (select 1 from public.user_activity_days a where a.user_id = c.id and a.day = c.sd + 7))))
    into retention from cohort c;

  select jsonb_build_object(
      'open', count(*) filter (where r.status = 'open'),
      'reviewing', count(*) filter (where r.status = 'reviewing'),
      'p1', count(*) filter (where r.status in ('open','reviewing') and r.priority = 1),
      'p2', count(*) filter (where r.status in ('open','reviewing') and r.priority = 2),
      'p3', count(*) filter (where r.status in ('open','reviewing') and r.priority >= 3),
      'created_in_range', count(*) filter (where r.created_at >= lo and r.created_at < hi),
      'resolved_in_range', count(*) filter (where r.resolved_at >= lo and r.resolved_at < hi),
      'appeals_open', (select count(*) from public.moderation_appeals a where a.status = 'open'))
    into reps from public.reports r;

  select coalesce(jsonb_agg(x.j order by x.n desc), '[]'::jsonb) into errors from (
    select count(*) as n, jsonb_build_object('name', e.name, 'count', count(*), 'users', count(distinct e.user_id),
             'last_seen', max(e.created_at),
             'paths', to_jsonb((array_agg(distinct e.path) filter (where coalesce(e.path, '') <> ''))[1:3])) as j
      from public.client_events e
     where e.kind = 'error' and e.created_at >= lo and e.created_at < hi
     group by e.name order by count(*) desc limit 20) x;

  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'p75', round(s.p75::numeric, 3), 'n', s.n) order by s.name), '[]'::jsonb) into vitals from (
    select e.name, percentile_cont(0.75) within group (order by e.value) as p75, count(*) as n
      from public.client_events e
     where e.kind = 'web_vital' and e.value is not null and e.created_at >= lo and e.created_at < hi
     group by e.name) s;

  select jsonb_build_object('tracking_started', ev_start,
           'errors', count(*) filter (where e.kind = 'error'), 'web_vitals', count(*) filter (where e.kind = 'web_vital'),
           'realtime', count(*) filter (where e.kind = 'realtime'), 'upload_failed', count(*) filter (where e.kind = 'upload_failed'))
    into events from public.client_events e where e.created_at >= lo and e.created_at < hi;

  return jsonb_build_object(
    'range', jsonb_build_object('from', d_from, 'to', d_to, 'days', d_to - d_from + 1, 'user_type', ut, 'generated_at', now()),
    'totals', totals, 'signups', signups, 'activity', activity, 'content', content, 'engagement', engagement,
    'retention', retention, 'reports', reps, 'client_events', events, 'errors', errors, 'vitals', vitals);
end $$;

-- ──────────────────────────────── users ────────────────────────────────
create or replace function public.admin_list_users(_q text default null, _filter text default 'all', _by_email boolean default false,
                                                   _before timestamptz default null, _before_id uuid default null, _limit integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support']);
  q text := nullif(btrim(coalesce(_q, '')), '');
  f text := coalesce(_filter, 'all');
  by_email boolean := coalesce(_by_email, false);
  lim integer := least(greatest(coalesce(_limit, 30), 1), 100);
  pat text; items jsonb; n integer; last_ca timestamptz; last_id uuid; counts jsonb;
begin
  if f not in ('all','real','demo','test','staff','suspended','banned','deactivated') then
    raise exception 'unknown filter' using errcode = '22023';
  end if;
  if q is not null and char_length(q) > 100 then raise exception 'search is limited to 100 characters' using errcode = '22001'; end if;
  if by_email then
    perform private.admin_require(array['super_admin','admin','support']);   -- email search is PII
    if q is null or char_length(q) < 3 then raise exception 'enter at least 3 characters of the email' using errcode = '22023'; end if;
    perform private.admin_audit('user_search_email', 'profile', null, jsonb_build_object('query', q, 'filter', f));
  end if;
  pat := '%' || private.like_escape(lower(case when by_email then q else btrim(coalesce(q, ''), '@ ') end)) || '%';

  with page as (
    select p.id, coalesce(p.created_at, 'epoch'::timestamptz) as ca, private.admin_profile_mini(p.id) || jsonb_build_object(
             'is_protected', p.is_protected, 'is_admin_legacy', p.is_admin, 'suspended_until', p.suspended_until,
             'created_at', p.created_at, 'last_active_at', p.last_active_at,
             'posts_count', p.posts_count, 'followers_count', p.followers_count, 'following_count', p.following_count,
             'roles', to_jsonb(private.staff_roles(p.id)),
             'open_reports', (select count(*) from public.reports r where r.status in ('open','reviewing')
                                and (r.target_owner_id = p.id or (r.target_type = 'profile' and r.target_id = p.id::text)))) as j
      from public.profiles p
     where (q is null
            or (by_email and exists (select 1 from auth.users u where u.id = p.id and lower(u.email) like pat))
            or (not by_email and (lower(p.handle) like pat or lower(p.display_name) like pat)))
       and case f
             when 'all' then true
             when 'real' then not p.is_demo and not p.is_test
             when 'demo' then p.is_demo
             when 'test' then p.is_test and not p.is_demo
             when 'staff' then p.is_admin or exists (select 1 from public.user_roles r where r.user_id = p.id
                                                       and r.role::text in ('super_admin','admin','moderator','support','analyst'))
             when 'suspended' then p.account_status = 'suspended' and (p.suspended_until is null or p.suspended_until > now())
             when 'banned' then p.account_status = 'banned'
             when 'deactivated' then p.account_status = 'deactivated'
           end
       and (_before is null or (coalesce(p.created_at, 'epoch'::timestamptz), p.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by coalesce(p.created_at, 'epoch'::timestamptz) desc, p.id desc
     limit lim
  )
  select jsonb_agg(x.j order by x.ca desc, x.id desc), count(*), min(x.ca) into items, n, last_ca from page x;
  if n = lim then
    select (x ->> 'id')::uuid into last_id from jsonb_array_elements(items) with ordinality e(x, i) order by i desc limit 1;
  end if;

  select jsonb_build_object(
      'all', count(*), 'real', count(*) filter (where not p.is_demo and not p.is_test), 'demo', count(*) filter (where p.is_demo),
      'test', count(*) filter (where p.is_test and not p.is_demo),
      'staff', (select count(*) from (select r.user_id from public.user_roles r where r.role::text in ('super_admin','admin','moderator','support','analyst')
                                       union select x.id from public.profiles x where x.is_admin) s),
      'suspended', count(*) filter (where p.account_status = 'suspended' and (p.suspended_until is null or p.suspended_until > now())),
      'banned', count(*) filter (where p.account_status = 'banned'),
      'deactivated', count(*) filter (where p.account_status = 'deactivated'))
    into counts from public.profiles p;

  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts,
    'next', case when n = lim then jsonb_build_object('before', last_ca, 'before_id', last_id) end);
end $$;

create or replace function public.admin_get_user(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); p public.profiles; u record;
begin
  select * into p from public.profiles where id = _id;
  if p.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  select a.last_sign_in_at, a.created_at, a.email_confirmed_at is not null as email_confirmed, a.banned_until,
         (select count(*) from auth.mfa_factors f where f.user_id = a.id and f.status = 'verified') as mfa_factors
    into u from auth.users a where a.id = _id;
  return jsonb_build_object(
    'profile', jsonb_build_object(
      'id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'bio', p.bio, 'species', p.species, 'aura_color', p.aura_color,
      'avatar_url', p.avatar_url, 'banner_url', p.banner_url, 'location', p.location, 'links', p.links, 'profile_link', p.profile_link,
      'frequency', p.frequency, 'mission', p.mission, 'created_at', p.created_at, 'is_demo', p.is_demo, 'is_test', p.is_test,
      'is_admin_legacy', p.is_admin, 'is_protected', p.is_protected, 'account_status', p.account_status,
      'effective_status', private.effective_status(p.account_status, p.suspended_until), 'suspended_until', p.suspended_until,
      'status_reason', p.status_reason, 'rank', p.rank, 'dimension_tier', p.dimension_tier, 'onboarding_complete', p.onboarding_complete,
      'last_active_at', p.last_active_at, 'handle_changed_at', p.handle_changed_at,
      'followers_count', p.followers_count, 'following_count', p.following_count, 'posts_count', p.posts_count),
    'auth', case when u.created_at is null then null else jsonb_build_object('last_sign_in_at', u.last_sign_in_at, 'created_at', u.created_at,
              'email_confirmed', u.email_confirmed, 'banned_until', u.banned_until, 'mfa_factors', u.mfa_factors) end,
    'roles', to_jsonb(private.staff_roles(_id)),
    'counts', jsonb_build_object(
      'posts', (select count(*) from public.transmissions t where t.author_id = _id and t.parent_id is null and t.deleted_at is null),
      'replies', (select count(*) from public.transmissions t where t.author_id = _id and t.parent_id is not null and t.deleted_at is null),
      'moderated', (select count(*) from public.transmissions t where t.author_id = _id and t.moderation_state <> 'visible'),
      'reactions_given', (select count(*) from public.reactions r where r.user_id = _id),
      'reports_filed', (select count(*) from public.reports r where r.reporter_id = _id),
      'reports_against', (select count(*) from public.reports r where r.target_owner_id = _id or (r.target_type = 'profile' and r.target_id = _id::text)),
      'activity_days', (select count(*) from public.user_activity_days a where a.user_id = _id),
      'communities_owned', (select count(*) from public.communities c where c.owner_id = _id)),
    'last_activity_day', (select max(a.day) from public.user_activity_days a where a.user_id = _id),
    'reports_against', coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
        select r.created_at, jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'priority', r.priority, 'target_type', r.target_type,
                 'target_id', r.target_id, 'created_at', r.created_at, 'resolution', r.resolution, 'reporter', private.admin_profile_mini(r.reporter_id)) as j
          from public.reports r where r.target_owner_id = _id or (r.target_type = 'profile' and r.target_id = _id::text)
         order by r.created_at desc limit 20) x), '[]'::jsonb),
    'reports_filed', coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
        select r.created_at, jsonb_build_object('id', r.id, 'reason', r.reason, 'status', r.status, 'target_type', r.target_type,
                 'target_id', r.target_id, 'created_at', r.created_at, 'resolution', r.resolution) as j
          from public.reports r where r.reporter_id = _id order by r.created_at desc limit 20) x), '[]'::jsonb),
    'moderation', (select coalesce(jsonb_agg(e order by (e ->> 'created_at') desc), '[]'::jsonb) from (
        select jsonb_array_elements(private.admin_actions_for('profile', array[_id::text], 40)) as e
        union all
        select jsonb_array_elements(private.admin_actions_for('transmission',
                 coalesce((select array_agg(t.id::text) from public.transmissions t where t.author_id = _id and (t.moderated_at is not null or t.moderation_state <> 'visible')), '{}'::text[]), 40))) z),
    'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'target_type', a.target_type, 'target_id', a.target_id, 'status', a.status,
                 'message', a.message, 'created_at', a.created_at, 'decided_at', a.decided_at, 'decision_note', a.decision_note) order by a.created_at desc)
          from public.moderation_appeals a where a.user_id = _id), '[]'::jsonb),
    'notes', private.admin_note_list('profile', _id::text));
end $$;

-- Sensitive read: always audited.
create or replace function public.admin_reveal_email(_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','support']); e text; c timestamptz;
begin
  select u.email, u.email_confirmed_at into e, c from auth.users u where u.id = _id;
  if not found then raise exception 'being not found' using errcode = 'P0002'; end if;
  perform private.admin_audit('user_view_email', 'profile', _id::text, jsonb_build_object('handle', private.handle_of(_id)));
  return jsonb_build_object('email', e, 'email_confirmed_at', c);
end $$;

create or replace function public.admin_set_account_status(_id uuid, _status text, _days integer default null, _reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); prev text; r text; aid uuid;
begin
  if _status is null or _status not in ('suspended', 'banned', 'active') then raise exception 'status must be suspended, banned or active' using errcode = '22023'; end if;
  select account_status into prev from public.profiles where id = _id;
  if prev is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if _status = 'banned' or (_status = 'active' and prev = 'banned') then
    perform private.admin_require(array['super_admin','admin']);           -- bans are an admin decision
  end if;
  r := private.admin_reason(_reason, _status <> 'active');
  aid := private.admin_apply_account(_id, _status, _days, r, null, true);
  perform private.admin_audit(case _status when 'suspended' then 'user_suspend' when 'banned' then 'user_ban' else 'user_restore' end,
    'profile', _id::text, jsonb_build_object('handle', private.handle_of(_id), 'days', _days, 'reason', r,
                                              'previous_status', prev, 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'moderation_action_id', aid);
end $$;

create or replace function public.admin_set_test_account(_id uuid, _is_test boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); prev boolean;
begin
  if _is_test is null then raise exception 'choose test or not test' using errcode = '22023'; end if;
  select is_test into prev from public.profiles where id = _id;
  if prev is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  update public.profiles set is_test = _is_test where id = _id;
  perform private.admin_audit(case when _is_test then 'user_mark_test' else 'user_unmark_test' end, 'profile', _id::text,
    jsonb_build_object('handle', private.handle_of(_id), 'previous', prev));
  return jsonb_build_object('ok', true, 'is_test', _is_test);
end $$;

-- Moderation edit of a being's display name and/or bio (null = leave unchanged, '' = clear bio).
create or replace function public.admin_update_profile(_id uuid, _display_name text default null, _bio text default null, _reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); p record; dn text; b text; r text; aid uuid;
begin
  select id, display_name, bio into p from public.profiles where id = _id for update;
  if p.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if _id <> v and cardinality(private.staff_roles(_id)) > 0 and not private.has_role(v, array['super_admin']) then
    raise exception 'only a super admin can edit a staff profile' using errcode = '42501';
  end if;
  r := private.admin_reason(_reason, true);
  dn := case when _display_name is null then p.display_name else btrim(_display_name) end;
  b := case when _bio is null then p.bio else nullif(btrim(_bio), '') end;
  if char_length(dn) not between 1 and 50 then raise exception 'display name must be 1–50 characters' using errcode = '22023'; end if;
  if b is not null and char_length(b) > 280 then raise exception 'bio is limited to 280 characters' using errcode = '22001'; end if;
  if dn = p.display_name and b is not distinct from p.bio then raise exception 'nothing changed' using errcode = '22023'; end if;
  update public.profiles set display_name = dn, bio = b where id = _id;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
  values (v, 'profile', _id::text, 'edit_profile', r, jsonb_build_object('old', jsonb_build_object('display_name', p.display_name, 'bio', p.bio),
                                                                            'new', jsonb_build_object('display_name', dn, 'bio', b)))
  returning id into aid;
  perform private.notify(_id, null, 'system', 'profile', _id,
    jsonb_build_object('event', 'profile_edited', 'text', 'edited your profile because it broke the community rules. Reason: ' || r), null);
  perform private.admin_audit('user_edit_profile', 'profile', _id::text, jsonb_build_object('handle', private.handle_of(_id), 'reason', r,
    'old', jsonb_build_object('display_name', p.display_name, 'bio', p.bio), 'new', jsonb_build_object('display_name', dn, 'bio', b), 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'display_name', dn, 'bio', b);
end $$;

create or replace function public.admin_set_rank(_id uuid, _rank integer default null, _dimension_tier integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); p record;
begin
  select id, rank, dimension_tier into p from public.profiles where id = _id for update;
  if p.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if _rank is null and _dimension_tier is null then raise exception 'nothing to change' using errcode = '22023'; end if;
  if _rank is not null and _rank not between 0 and 6 then raise exception 'rank must be 0–6' using errcode = '22023'; end if;
  if _dimension_tier is not null and _dimension_tier not in (3, 5, 7, 12) then raise exception 'dimension tier must be 3, 5, 7 or 12' using errcode = '22023'; end if;
  update public.profiles set rank = coalesce(_rank, rank), dimension_tier = coalesce(_dimension_tier, dimension_tier) where id = _id;
  perform private.admin_audit('user_set_rank', 'profile', _id::text, jsonb_build_object('handle', private.handle_of(_id),
    'old', jsonb_build_object('rank', p.rank, 'dimension_tier', p.dimension_tier),
    'new', jsonb_build_object('rank', coalesce(_rank, p.rank), 'dimension_tier', coalesce(_dimension_tier, p.dimension_tier))));
  return jsonb_build_object('ok', true, 'rank', coalesce(_rank, p.rank), 'dimension_tier', coalesce(_dimension_tier, p.dimension_tier));
end $$;

create or replace function public.admin_set_role(_id uuid, _role text, _grant boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin']); demo boolean; before text[];
begin
  if _role is null or _role not in ('super_admin','admin','moderator','support','analyst') then raise exception 'unknown staff role' using errcode = '22023'; end if;
  if _grant is null then raise exception 'choose grant or revoke' using errcode = '22023'; end if;
  select is_demo into demo from public.profiles where id = _id;
  if demo is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if demo and _grant then raise exception 'demo profiles cannot hold staff roles' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('alienbook.admin_roles'));
  before := private.staff_roles(_id);
  if _grant then
    insert into public.user_roles (user_id, role) values (_id, _role::public.app_role) on conflict (user_id, role) do nothing;
  else
    if _role = 'super_admin' and 'super_admin' = any(before)
       and not exists (select 1 from public.user_roles r where r.role = 'super_admin' and r.user_id <> _id) then
      raise exception 'the last super admin cannot be removed' using errcode = '42501';
    end if;
    delete from public.user_roles where user_id = _id and role = _role::public.app_role;
    if _role = 'admin' then update public.profiles set is_admin = false where id = _id and is_admin; end if;
  end if;
  perform private.admin_audit(case when _grant then 'role_grant' else 'role_revoke' end, 'profile', _id::text,
    jsonb_build_object('handle', private.handle_of(_id), 'role', _role, 'before', to_jsonb(before), 'after', to_jsonb(private.staff_roles(_id))));
  return jsonb_build_object('ok', true, 'roles', to_jsonb(private.staff_roles(_id)));
end $$;

-- Permanent deletion (super_admin, typed confirmation). Cascades from auth.users; posts other
-- beings replied under become tombstones (profiles_before_delete); communities pass to an heir.
create or replace function public.admin_delete_user(_id uuid, _confirm_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin']); p record;
begin
  select id, handle, is_demo, is_test, posts_count, followers_count, created_at into p from public.profiles where id = _id;
  if p.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if _id = v then raise exception 'delete your own account from Settings instead' using errcode = '42501'; end if;
  if cardinality(private.staff_roles(_id)) > 0 then raise exception 'revoke this account''s staff roles before deleting it' using errcode = '42501'; end if;
  if lower(btrim(coalesce(_confirm_handle, ''), '@ ')) <> lower(p.handle) then
    raise exception 'type the handle exactly to confirm' using errcode = '22023';
  end if;
  perform private.admin_audit('user_hard_delete', 'profile', _id::text, jsonb_build_object('handle', p.handle, 'is_demo', p.is_demo,
    'is_test', p.is_test, 'posts_count', p.posts_count, 'followers_count', p.followers_count, 'created_at', p.created_at));
  delete from auth.users where id = _id;
  return jsonb_build_object('deleted', true, 'handle', p.handle);
end $$;

create or replace function public.admin_add_note(_target_type text, _target_id text, _body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); b text := btrim(coalesce(_body, '')); nid uuid;
begin
  if _target_type is null or _target_type not in ('profile','report','transmission','community','appeal') then raise exception 'unknown note target' using errcode = '22023'; end if;
  if _target_id is null or char_length(_target_id) not between 1 and 64 then raise exception 'invalid target' using errcode = '22023'; end if;
  if char_length(b) = 0 then raise exception 'write a note first' using errcode = '22023'; end if;
  if char_length(b) > 2000 then raise exception 'notes are limited to 2000 characters' using errcode = '22001'; end if;
  insert into public.admin_notes (target_type, target_id, author_id, body) values (_target_type, _target_id, v, b) returning id into nid;
  perform private.admin_audit('note_add', _target_type, _target_id, jsonb_build_object('note_id', nid, 'length', char_length(b)));
  return jsonb_build_object('id', nid, 'body', b, 'created_at', now(), 'author', private.admin_profile_mini(v));
end $$;

-- ─────────────────────────────── content ───────────────────────────────
create or replace function public.admin_list_content(_filter text default 'all', _q text default null, _author text default null,
                                                     _from timestamptz default null, _to timestamptz default null,
                                                     _before timestamptz default null, _before_id uuid default null, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support']);
  f text := coalesce(_filter, 'all'); q text := nullif(btrim(coalesce(_q, '')), ''); aid uuid;
  lim integer := least(greatest(coalesce(_limit, 30), 1), 100); items jsonb; n integer; last_ca timestamptz; last_id uuid;
begin
  if f not in ('all','posts','replies','hidden','removed','moderated','reported','demo','real','test','deleted','pinned') then
    raise exception 'unknown filter' using errcode = '22023';
  end if;
  if q is not null and char_length(q) > 200 then raise exception 'search is limited to 200 characters' using errcode = '22001'; end if;
  if nullif(btrim(coalesce(_author, ''), '@ '), '') is not null then
    select id into aid from public.profiles where lower(handle) = lower(btrim(_author, '@ '));
    if aid is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null, 'author_missing', true); end if;
  end if;
  with page as (
    select t as row, coalesce(t.created_at, 'epoch'::timestamptz) as ca, t.id
      from public.transmissions t left join public.profiles p on p.id = t.author_id
     where case f
             when 'all' then true
             when 'posts' then t.parent_id is null
             when 'replies' then t.parent_id is not null
             when 'hidden' then t.moderation_state = 'hidden'
             when 'removed' then t.moderation_state = 'removed'
             when 'moderated' then t.moderation_state <> 'visible'
             when 'reported' then exists (select 1 from public.reports r where r.target_type in ('transmission','comment')
                                            and r.target_id = t.id::text and r.status in ('open','reviewing'))
             when 'demo' then coalesce(p.is_demo, false)
             when 'real' then p.id is not null and not p.is_demo and not p.is_test
             when 'test' then coalesce(p.is_test, false) and not coalesce(p.is_demo, false)
             when 'deleted' then t.deleted_at is not null
             when 'pinned' then t.pinned
           end
       and (aid is null or t.author_id = aid)
       and (q is null or t.content ilike '%' || private.like_escape(q) || '%')
       and (_from is null or t.created_at >= _from)
       and (_to is null or t.created_at < _to)
       and (_before is null or (coalesce(t.created_at, 'epoch'::timestamptz), t.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by coalesce(t.created_at, 'epoch'::timestamptz) desc, t.id desc
     limit lim
  )
  select jsonb_agg(private.admin_content_json(x.row) order by x.ca desc, x.id desc), count(*), min(x.ca) into items, n, last_ca from page x;
  if n = lim then
    select (x ->> 'id')::uuid into last_id from jsonb_array_elements(items) with ordinality e(x, i) order by i desc limit 1;
  end if;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('before', last_ca, 'before_id', last_id) end);
end $$;

create or replace function public.admin_get_content(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); t public.transmissions; par public.transmissions;
begin
  select * into t from public.transmissions where id = _id;
  if t.id is null then raise exception 'transmission not found' using errcode = 'P0002'; end if;
  if t.parent_id is not null then select * into par from public.transmissions where id = t.parent_id; end if;
  return jsonb_build_object(
    'item', private.admin_content_json(t),
    'parent', case when par.id is null then null else jsonb_build_object('id', par.id, 'excerpt', left(par.content, 280),
                'author', private.admin_profile_mini(par.author_id), 'moderation_state', par.moderation_state, 'deleted', par.deleted_at is not null) end,
    'revisions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'content', r.content, 'media_urls', to_jsonb(r.media_urls), 'created_at', r.created_at)
                   order by r.created_at desc) from public.transmission_revisions r where r.transmission_id = _id), '[]'::jsonb),
    'moderation', private.admin_actions_for('transmission', array[_id::text], 50),
    'reports', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details, 'status', r.status,
                   'priority', r.priority, 'created_at', r.created_at, 'resolution', r.resolution, 'reporter', private.admin_profile_mini(r.reporter_id))
                   order by r.created_at desc) from public.reports r where r.target_type in ('transmission','comment') and r.target_id = _id::text), '[]'::jsonb),
    'notes', private.admin_note_list('transmission', _id::text));
end $$;

create or replace function public.admin_moderate_content(_id uuid, _action text, _reason text default null, _report_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); r text; aid uuid; t record;
begin
  if _action is null or _action not in ('hide','remove','restore','pin','unpin') then raise exception 'unknown content action' using errcode = '22023'; end if;
  r := private.admin_reason(_reason, _action in ('hide', 'remove'));
  if _report_id is not null and not exists (select 1 from public.reports where id = _report_id) then raise exception 'report not found' using errcode = 'P0002'; end if;
  aid := private.admin_apply_content(_id, _action, r, _report_id, true);
  select moderation_state, pinned, author_id into t from public.transmissions where id = _id;
  perform private.admin_audit('content_' || _action, 'transmission', _id::text, jsonb_build_object('reason', r,
    'author', private.handle_of(t.author_id), 'report_id', _report_id, 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'moderation_state', t.moderation_state, 'pinned', t.pinned, 'moderation_action_id', aid);
end $$;

-- ─────────────────────────────── reports ───────────────────────────────
create or replace function private.admin_report_json(r public.reports) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'reporter', private.admin_profile_mini(r.reporter_id), 'target_type', r.target_type, 'target_id', r.target_id,
    'reason', r.reason, 'details', r.details, 'status', r.status, 'priority', r.priority, 'created_at', r.created_at,
    'assigned', case when r.assigned_to is null then null else private.admin_profile_mini(r.assigned_to) end,
    'resolved_by', private.handle_of(r.resolved_by), 'resolved_at', r.resolved_at, 'resolution', r.resolution, 'resolution_note', r.resolution_note,
    'target', private.admin_report_target(r.target_type, r.target_id),
    'target_active_reports', (select count(*) from public.reports x where x.target_id = r.target_id and x.status in ('open','reviewing')
                                and (x.target_type = r.target_type or (x.target_type in ('transmission','comment') and r.target_type in ('transmission','comment')))),
    'target_total_reports', (select count(*) from public.reports x where x.target_id = r.target_id
                                and (x.target_type = r.target_type or (x.target_type in ('transmission','comment') and r.target_type in ('transmission','comment')))));
$$;

create or replace function public.admin_list_reports(_status text default 'active', _priority integer default null, _target_type text default null,
                                                     _assigned text default null, _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support']);
  st text := coalesce(_status, 'active'); tt text := nullif(_target_type, ''); asg text := nullif(_assigned, '');
  lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
  items jsonb; n integer; counts jsonb; queue boolean;
begin
  if st not in ('active','open','reviewing','resolved','dismissed','all') then raise exception 'unknown status' using errcode = '22023'; end if;
  if tt is not null and tt not in ('transmission','comment','profile','community','message','channel') then raise exception 'unknown target type' using errcode = '22023'; end if;
  if asg is not null and asg not in ('me','unassigned','any') then raise exception 'unknown assignment filter' using errcode = '22023'; end if;
  if _priority is not null and _priority not between 1 and 3 then raise exception 'priority is 1–3' using errcode = '22023'; end if;
  queue := st in ('active','open','reviewing');
  with page as (
    select r from public.reports r
     where (st = 'all' or (st = 'active' and r.status in ('open','reviewing')) or r.status = st)
       and (_priority is null or r.priority = _priority or (_priority = 3 and r.priority > 3))
       and (tt is null or r.target_type = tt or (tt = 'transmission' and r.target_type = 'comment'))
       and (asg is null or asg = 'any' or (asg = 'me' and r.assigned_to = v) or (asg = 'unassigned' and r.assigned_to is null))
     order by case when queue then r.priority end asc nulls last,
              case when queue then r.created_at end asc,
              coalesce(r.resolved_at, r.created_at) desc, r.id
     offset off limit lim
  )
  select jsonb_agg(private.admin_report_json(p.r)), count(*) into items, n from page p;
  select jsonb_build_object(
      'active', count(*) filter (where r.status in ('open','reviewing')), 'open', count(*) filter (where r.status = 'open'),
      'reviewing', count(*) filter (where r.status = 'reviewing'), 'resolved', count(*) filter (where r.status = 'resolved'),
      'dismissed', count(*) filter (where r.status = 'dismissed'),
      'mine', count(*) filter (where r.status in ('open','reviewing') and r.assigned_to = v),
      'by_type', (select coalesce(jsonb_object_agg(x.t, x.n), '{}'::jsonb) from (
                    select case when y.target_type = 'comment' then 'transmission' else y.target_type end as t, count(*) as n
                      from public.reports y where y.status in ('open','reviewing') group by 1) x),
      'appeals_open', (select count(*) from public.moderation_appeals a where a.status = 'open'))
    into counts from public.reports r;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts,
    'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.admin_get_report(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); r public.reports; grp text[];
begin
  select * into r from public.reports where id = _id;
  if r.id is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  grp := case when r.target_type in ('transmission','comment') then array['transmission','comment'] else array[r.target_type] end;
  return jsonb_build_object(
    'report', private.admin_report_json(r),
    'related', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'reason', x.reason, 'details', x.details, 'status', x.status, 'created_at', x.created_at,
                   'reporter', private.admin_profile_mini(x.reporter_id)) order by x.created_at desc)
                 from public.reports x where x.target_type = any(grp) and x.target_id = r.target_id and x.id <> r.id), '[]'::jsonb),
    'moderation', private.admin_actions_for(case when r.target_type = 'comment' then 'transmission' else r.target_type end, array[r.target_id], 30),
    'notes', private.admin_note_list('report', r.id::text));
end $$;

create or replace function public.admin_assign_report(_id uuid, _assignee uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); a uuid := coalesce(_assignee, (select auth.uid())); st text;
begin
  if a <> v and not private.has_role(a, array['super_admin','admin','moderator']) then
    raise exception 'reports can only be assigned to moderators or admins' using errcode = '22023';
  end if;
  select status into st from public.reports where id = _id for update;
  if st is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  if st not in ('open','reviewing') then raise exception 'this report is already closed' using errcode = '22023'; end if;
  update public.reports set assigned_to = a, status = 'reviewing' where id = _id;
  perform private.admin_audit('report_assign', 'report', _id::text, jsonb_build_object('assignee', private.handle_of(a), 'previous_status', st));
  return jsonb_build_object('ok', true, 'assigned', private.admin_profile_mini(a));
end $$;

create or replace function public.admin_resolve_report(_id uuid, _resolution text, _note text default null, _apply boolean default true,
                                                       _days integer default 7, _all_for_target boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator']);
  rep public.reports; note text; grp text[]; aid uuid; subject uuid; tid uuid; n integer := 0; rr record;
  applied boolean := coalesce(_apply, true) and _resolution is distinct from 'no_action';
begin
  if _resolution is null or _resolution not in ('no_action','content_removed','content_hidden','user_suspended','user_banned') then
    raise exception 'unknown resolution' using errcode = '22023';
  end if;
  if _resolution = 'user_banned' then perform private.admin_require(array['super_admin','admin']); end if;
  note := private.admin_reason(_note, false);
  select * into rep from public.reports where id = _id for update;
  if rep.id is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  if rep.status not in ('open','reviewing') then raise exception 'this report is already closed' using errcode = '22023'; end if;
  grp := case when rep.target_type in ('transmission','comment') then array['transmission','comment'] else array[rep.target_type] end;

  if applied then
    if _resolution in ('content_removed','content_hidden') then
      if rep.target_type not in ('transmission','comment') then raise exception 'only reports about transmissions can remove or hide content' using errcode = '22023'; end if;
      tid := private.try_uuid(rep.target_id);
      aid := private.admin_apply_content(tid, case _resolution when 'content_removed' then 'remove' else 'hide' end,
                                         coalesce(note, 'Reported for ' || rep.reason), rep.id, true);
    else
      subject := private.admin_report_subject(rep);
      if subject is null then raise exception 'could not find the account behind this report' using errcode = '22023'; end if;
      aid := private.admin_apply_account(subject, case _resolution when 'user_banned' then 'banned' else 'suspended' end,
                                         case when _resolution = 'user_suspended' then coalesce(_days, 7) end,
                                         coalesce(note, 'Reported for ' || rep.reason), rep.id, true);
    end if;
  end if;

  for rr in
    update public.reports set status = 'resolved', resolved_by = v, resolved_at = now(), resolution = _resolution, resolution_note = note
     where id = rep.id or (coalesce(_all_for_target, true) and target_type = any(grp) and target_id = rep.target_id and status in ('open','reviewing'))
    returning id, reporter_id
  loop
    n := n + 1;
    perform private.notify(rr.reporter_id, null, 'system', 'report', rr.id,
      jsonb_build_object('event', 'report_reviewed', 'report_id', rr.id, 'text', 'reviewed your report. Thank you for helping keep Alienbook safe.'),
      'report_reviewed:' || rr.id);
  end loop;
  perform private.admin_audit('report_resolve', 'report', _id::text, jsonb_build_object('resolution', _resolution, 'applied', applied,
    'note', note, 'days', case when _resolution = 'user_suspended' then coalesce(_days, 7) end, 'reports_closed', n,
    'target_type', rep.target_type, 'target_id', rep.target_id, 'subject', private.handle_of(subject), 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'reports_closed', n, 'moderation_action_id', aid);
end $$;

create or replace function public.admin_dismiss_report(_id uuid, _note text default null, _all_for_target boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); rep public.reports; note text; grp text[]; n integer := 0; rr record;
begin
  note := private.admin_reason(_note, false);
  select * into rep from public.reports where id = _id for update;
  if rep.id is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  if rep.status not in ('open','reviewing') then raise exception 'this report is already closed' using errcode = '22023'; end if;
  grp := case when rep.target_type in ('transmission','comment') then array['transmission','comment'] else array[rep.target_type] end;
  for rr in
    update public.reports set status = 'dismissed', resolved_by = v, resolved_at = now(), resolution = 'dismissed', resolution_note = note
     where id = rep.id or (coalesce(_all_for_target, false) and target_type = any(grp) and target_id = rep.target_id and status in ('open','reviewing'))
    returning id, reporter_id
  loop
    n := n + 1;
    perform private.notify(rr.reporter_id, null, 'system', 'report', rr.id,
      jsonb_build_object('event', 'report_reviewed', 'report_id', rr.id, 'text', 'reviewed your report. Thank you for helping keep Alienbook safe.'),
      'report_reviewed:' || rr.id);
  end loop;
  perform private.admin_audit('report_dismiss', 'report', _id::text, jsonb_build_object('note', note, 'reports_closed', n,
    'target_type', rep.target_type, 'target_id', rep.target_id));
  return jsonb_build_object('ok', true, 'reports_closed', n);
end $$;

-- ─────────────────────────────── appeals ───────────────────────────────
create or replace function public.admin_list_appeals(_status text default 'open', _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); st text := coalesce(_status, 'open');
        lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0); items jsonb; n integer; counts jsonb;
begin
  if st not in ('open','upheld','overturned','all') then raise exception 'unknown status' using errcode = '22023'; end if;
  with page as (
    select a.* from public.moderation_appeals a where st = 'all' or a.status = st
     order by case when st = 'open' then a.created_at end asc, coalesce(a.decided_at, a.created_at) desc, a.id
     offset off limit lim
  )
  select jsonb_agg(jsonb_build_object('id', a.id, 'user', private.admin_profile_mini(a.user_id), 'target_type', a.target_type, 'target_id', a.target_id,
           'message', a.message, 'status', a.status, 'created_at', a.created_at, 'decided_at', a.decided_at, 'decision_note', a.decision_note,
           'decided_by', private.handle_of(a.decided_by), 'target', private.admin_report_target(a.target_type, a.target_id),
           'action', (select jsonb_build_object('action', m.action, 'reason', m.reason, 'created_at', m.created_at, 'actor', private.handle_of(m.actor_id))
                        from public.moderation_actions m where m.id = a.action_id))), count(*)
    into items, n from page a;
  select jsonb_build_object('open', count(*) filter (where status = 'open'), 'upheld', count(*) filter (where status = 'upheld'),
                            'overturned', count(*) filter (where status = 'overturned')) into counts from public.moderation_appeals;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts, 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.admin_decide_appeal(_id uuid, _decision text, _note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); a public.moderation_appeals; note text; aid uuid; tgt uuid;
begin
  if _decision is null or _decision not in ('upheld','overturned') then raise exception 'decision must be upheld or overturned' using errcode = '22023'; end if;
  note := private.admin_reason(_note, false);
  select * into a from public.moderation_appeals where id = _id for update;
  if a.id is null then raise exception 'appeal not found' using errcode = 'P0002'; end if;
  if a.status <> 'open' then raise exception 'this appeal was already decided' using errcode = '22023'; end if;
  tgt := private.try_uuid(a.target_id);
  if _decision = 'overturned' then
    if a.target_type = 'transmission' then
      aid := private.admin_apply_content(tgt, 'restore', coalesce(note, 'Appeal overturned'), null, false);
    elsif a.target_type = 'profile' then
      if (select account_status from public.profiles where id = tgt) = 'banned' then perform private.admin_require(array['super_admin','admin']); end if;
      aid := private.admin_apply_account(tgt, 'active', null, coalesce(note, 'Appeal overturned'), null, false);
    end if;
  end if;
  update public.moderation_appeals set status = _decision, decided_by = v, decided_at = now(), decision_note = note where id = _id;
  perform private.notify(a.user_id, null, 'system', 'appeal', a.id, jsonb_build_object('event', 'appeal_' || _decision, 'appeal_id', a.id,
    'text', case when _decision = 'overturned' then 'reviewed your appeal and reversed the decision.' else 'reviewed your appeal and kept the decision in place.' end
            || coalesce(' Note: ' || note, '')), 'appeal:' || a.id);
  perform private.admin_audit('appeal_' || _decision, 'appeal', _id::text, jsonb_build_object('note', note, 'target_type', a.target_type,
    'target_id', a.target_id, 'user', private.handle_of(a.user_id), 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'status', _decision, 'moderation_action_id', aid);
end $$;

-- ───────────────────────────── communities ─────────────────────────────
create or replace function private.admin_community_json(c public.communities) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'topic', c.topic, 'description', c.description,
    'visibility', c.visibility, 'status', c.status, 'member_count', c.member_count, 'accent', c.accent, 'avatar_url', c.avatar_url,
    'created_at', c.created_at, 'owner', private.admin_profile_mini(c.owner_id),
    'members_actual', (select count(*) from public.community_members m where m.community_id = c.id),
    'mods', (select count(*) from public.community_members m where m.community_id = c.id and m.role in ('mod','owner')),
    'posts', (select count(*) from public.transmissions t where t.community_id = c.id and t.parent_id is null and t.deleted_at is null),
    'open_reports', (select count(*) from public.reports r where r.target_type = 'community' and r.target_id = c.id::text and r.status in ('open','reviewing')),
    'content_reports', (select count(*) from public.reports r join public.transmissions t on r.target_id = t.id::text
                         where r.target_type in ('transmission','comment') and t.community_id = c.id and r.status in ('open','reviewing')));
$$;

create or replace function public.admin_list_communities(_q text default null, _status text default 'all', _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); st text := coalesce(_status, 'all');
        q text := nullif(btrim(coalesce(_q, '')), ''); lim integer := least(greatest(coalesce(_limit, 30), 1), 100);
        off integer := greatest(coalesce(_offset, 0), 0); items jsonb; n integer; counts jsonb;
begin
  if st not in ('all','active','suspended','archived','reported') then raise exception 'unknown status' using errcode = '22023'; end if;
  if q is not null and char_length(q) > 100 then raise exception 'search is limited to 100 characters' using errcode = '22001'; end if;
  with page as (
    select c from public.communities c
     where (st = 'all' or c.status = st
            or (st = 'reported' and exists (select 1 from public.reports r where r.target_type = 'community' and r.target_id = c.id::text and r.status in ('open','reviewing'))))
       and (q is null or c.name ilike '%' || private.like_escape(q) || '%' or c.slug ilike '%' || private.like_escape(q) || '%')
     order by c.member_count desc, c.created_at desc, c.id offset off limit lim
  )
  select jsonb_agg(private.admin_community_json(p.c)), count(*) into items, n from page p;
  select jsonb_build_object('all', count(*), 'active', count(*) filter (where status = 'active'),
           'suspended', count(*) filter (where status = 'suspended'), 'archived', count(*) filter (where status = 'archived'),
           'reported', (select count(distinct r.target_id) from public.reports r where r.target_type = 'community' and r.status in ('open','reviewing')))
    into counts from public.communities;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts, 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.admin_get_community(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); c public.communities;
begin
  select * into c from public.communities where id = _id;
  if c.id is null then raise exception 'community not found' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'community', private.admin_community_json(c),
    'moderators', coalesce((select jsonb_agg(private.admin_profile_mini(m.user_id) || jsonb_build_object('role', m.role, 'since', m.created_at)
                     order by (m.role = 'owner') desc, m.created_at) from public.community_members m where m.community_id = _id and m.role in ('mod','owner')), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(private.admin_report_json(r) order by r.created_at desc) from public.reports r
                  where r.status in ('open','reviewing') and ((r.target_type = 'community' and r.target_id = _id::text)
                     or (r.target_type in ('transmission','comment') and exists (select 1 from public.transmissions t where t.id::text = r.target_id and t.community_id = _id)))), '[]'::jsonb),
    'moderation', private.admin_actions_for('community', array[_id::text], 30),
    'notes', private.admin_note_list('community', _id::text));
end $$;

create or replace function public.admin_moderate_community(_id uuid, _action text, _reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); c record; r text; st text; aid uuid;
begin
  if _action is null or _action not in ('suspend','restore','archive') then raise exception 'action must be suspend, restore or archive' using errcode = '22023'; end if;
  r := private.admin_reason(_reason, _action <> 'restore');
  select id, owner_id, status, name into c from public.communities where id = _id for update;
  if c.id is null then raise exception 'community not found' using errcode = 'P0002'; end if;
  st := case _action when 'suspend' then 'suspended' when 'archive' then 'archived' else 'active' end;
  update public.communities set status = st where id = _id;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
  values (v, 'community', _id::text, 'community_' || _action, r, jsonb_build_object('previous_status', c.status)) returning id into aid;
  perform private.notify(c.owner_id, null, 'system', 'community', _id, jsonb_build_object('event', 'community_' || _action, 'community_id', _id,
    'text', case _action when 'suspend' then 'suspended your community ' when 'archive' then 'archived your community ' else 'restored your community ' end
            || c.name || '.' || coalesce(' Reason: ' || r, '')), null);
  perform private.admin_audit('community_' || _action, 'community', _id::text, jsonb_build_object('name', c.name, 'reason', r,
    'previous_status', c.status, 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'status', st);
end $$;

create or replace function public.admin_transfer_community(_id uuid, _new_owner uuid, _reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); c record; r text; aid uuid;
begin
  r := private.admin_reason(_reason, true);
  select id, owner_id, name into c from public.communities where id = _id for update;
  if c.id is null then raise exception 'community not found' using errcode = 'P0002'; end if;
  if _new_owner is null or not exists (select 1 from public.profiles where id = _new_owner) then raise exception 'new owner not found' using errcode = 'P0002'; end if;
  if _new_owner = c.owner_id then raise exception 'that being already owns this community' using errcode = '22023'; end if;
  if not private.is_active_user(_new_owner) then raise exception 'the new owner''s account is not active' using errcode = '22023'; end if;
  update public.community_members set role = 'mod' where community_id = _id and user_id = c.owner_id;
  delete from public.community_bans where community_id = _id and user_id = _new_owner;
  insert into public.community_members (community_id, user_id, role) values (_id, _new_owner, 'owner')
  on conflict (community_id, user_id) do update set role = 'owner';
  update public.communities set owner_id = _new_owner where id = _id;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
  values (v, 'community', _id::text, 'community_transfer', r, jsonb_build_object('from', c.owner_id, 'to', _new_owner)) returning id into aid;
  perform private.notify(_new_owner, null, 'system', 'community', _id, jsonb_build_object('event', 'community_transfer_in', 'community_id', _id,
    'text', 'made you the owner of ' || c.name || '.'), null);
  perform private.notify(c.owner_id, null, 'system', 'community', _id, jsonb_build_object('event', 'community_transfer_out', 'community_id', _id,
    'text', 'transferred ownership of ' || c.name || ' to @' || private.handle_of(_new_owner) || '. You remain a moderator. Reason: ' || r), null);
  perform private.admin_audit('community_transfer', 'community', _id::text, jsonb_build_object('name', c.name, 'reason', r,
    'from', private.handle_of(c.owner_id), 'to', private.handle_of(_new_owner), 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'owner', private.admin_profile_mini(_new_owner));
end $$;

-- ───────────────────────── demo profiles & automation ─────────────────────────
-- The content automation runs outside this system (direct DB writes as postgres, ~14:30 UTC daily).
-- Health is derived from the rows it writes; nothing here schedules or runs it.
create or replace function public.admin_list_demo_profiles(_q text default null, _offset integer default 0, _limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support','analyst']);
        q text := nullif(btrim(coalesce(_q, ''), '@ '), ''); lim integer := least(greatest(coalesce(_limit, 100), 1), 500);
        off integer := greatest(coalesce(_offset, 0), 0); items jsonb; n integer; wk timestamptz := now() - interval '7 days';
begin
  if q is not null and char_length(q) > 100 then raise exception 'search is limited to 100 characters' using errcode = '22001'; end if;
  with s as (
    select p.id, p.created_at,
           (select max(t.inserted_at) from public.transmissions t where t.author_id = p.id) as last_write,
           (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is null) as posts,
           (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is not null) as replies,
           (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is null and t.inserted_at >= wk) as posts_7d,
           (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is not null and t.inserted_at >= wk) as replies_7d,
           (select count(*) from public.follows f where f.follower_id = p.id) as follows_given,
           (select count(*) from public.follows f where f.follower_id = p.id and f.inserted_at >= wk) as follows_7d,
           p.followers_count
      from public.profiles p
     where p.is_demo and (q is null or p.handle ilike '%' || private.like_escape(q) || '%' or p.display_name ilike '%' || private.like_escape(q) || '%')
  ), page as (select * from s order by s.last_write desc nulls last, s.id offset off limit lim)
  select jsonb_agg(private.admin_profile_mini(x.id) || jsonb_build_object('created_at', x.created_at, 'last_write', x.last_write,
           'posts', x.posts, 'replies', x.replies, 'posts_7d', x.posts_7d, 'replies_7d', x.replies_7d, 'follows_given', x.follows_given,
           'follows_7d', x.follows_7d, 'followers_count', x.followers_count) order by x.last_write desc nulls last, x.id), count(*)
    into items, n from page x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'total', (select count(*) from public.profiles where is_demo),
    'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.admin_automation_health(_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','analyst']);
  d integer := least(greatest(coalesce(_days, 30), 7), 90);
  today date := (now() at time zone 'utc')::date;
  since timestamptz := ((now() at time zone 'utc')::date - least(greatest(coalesce(_days, 30), 7), 90) + 1)::timestamp at time zone 'utc';
  runs jsonb; days jsonb; last_event timestamptz; typical text; totals jsonb;
begin
  -- Rows written by demo beings, grouped into runs: a gap of more than 2 hours starts a new run.
  with ev as (
    select t.inserted_at as ts, case when t.parent_id is null then 'post' else 'reply' end as k
      from public.transmissions t join public.profiles p on p.id = t.author_id
     where p.is_demo and t.inserted_at >= since - interval '1 day'
    union all
    select f.inserted_at, 'follow' from public.follows f join public.profiles p on p.id = f.follower_id
     where p.is_demo and f.inserted_at >= since - interval '1 day'
  ), o as (
    select ev.ts, ev.k, case when lag(ev.ts) over w is null or ev.ts - lag(ev.ts) over w > interval '2 hours' then 1 else 0 end as brk
      from ev window w as (order by ev.ts)
  ), g as (
    select o.ts, o.k, sum(o.brk) over (order by o.ts rows between unbounded preceding and current row) as run from o
  ), r as (
    select g.run, min(g.ts) as started, max(g.ts) as ended, count(*) filter (where g.k = 'post') as posts,
           count(*) filter (where g.k = 'reply') as replies, count(*) filter (where g.k = 'follow') as follows
      from g group by g.run
  )
  select coalesce(jsonb_agg(jsonb_build_object('started', r.started, 'ended', r.ended, 'posts', r.posts, 'replies', r.replies,
           'follows', r.follows, 'rows', r.posts + r.replies + r.follows) order by r.started desc), '[]'::jsonb)
    into runs from r where r.started >= since;

  select jsonb_agg(jsonb_build_object('day', g.day::date,
           'posts', coalesce(tp.posts, 0), 'replies', coalesce(tp.replies, 0), 'follows', coalesce(fp.n, 0),
           'runs', (select count(*) from jsonb_array_elements(runs) x where ((x ->> 'started')::timestamptz at time zone 'utc')::date = g.day::date),
           'status', case when exists (select 1 from jsonb_array_elements(runs) x where ((x ->> 'started')::timestamptz at time zone 'utc')::date = g.day::date) then 'ran'
                          when coalesce(tp.posts, 0) + coalesce(tp.replies, 0) + coalesce(fp.n, 0) > 0 then 'continued'
                          when g.day::date = today then 'pending' else 'missed' end) order by g.day desc)
    into days
    from generate_series((today - d + 1)::timestamp, today::timestamp, interval '1 day') g(day)
    left join (select (t.inserted_at at time zone 'utc')::date as dd, count(*) filter (where t.parent_id is null) as posts,
                      count(*) filter (where t.parent_id is not null) as replies
                 from public.transmissions t join public.profiles p on p.id = t.author_id
                where p.is_demo and t.inserted_at >= since group by 1) tp on tp.dd = g.day::date
    left join (select (f.inserted_at at time zone 'utc')::date as dd, count(*) as n
                 from public.follows f join public.profiles p on p.id = f.follower_id
                where p.is_demo and f.inserted_at >= since group by 1) fp on fp.dd = g.day::date;

  select greatest((select max(t.inserted_at) from public.transmissions t join public.profiles p on p.id = t.author_id where p.is_demo),
                  (select max(f.inserted_at) from public.follows f join public.profiles p on p.id = f.follower_id where p.is_demo))
    into last_event;

  select to_char(make_interval(secs => percentile_cont(0.5) within group (order by extract(epoch from ((x ->> 'started')::timestamptz at time zone 'utc')::time))), 'HH24:MI')
    into typical from jsonb_array_elements(runs) x;

  select jsonb_build_object('demo_profiles', (select count(*) from public.profiles where is_demo),
      'posts', (select count(*) from public.transmissions t join public.profiles p on p.id = t.author_id where p.is_demo and t.parent_id is null),
      'replies', (select count(*) from public.transmissions t join public.profiles p on p.id = t.author_id where p.is_demo and t.parent_id is not null),
      'follows', (select count(*) from public.follows f join public.profiles p on p.id = f.follower_id where p.is_demo))
    into totals;

  return jsonb_build_object(
    'window_days', d, 'since', since, 'generated_at', now(), 'gap_hours', 2,
    'runs', runs, 'days', coalesce(days, '[]'::jsonb), 'totals', totals,
    'last_run', runs -> 0, 'last_event_at', last_event,
    'typical_start_utc', typical,
    'expected_next_estimate', case when runs -> 0 is not null then ((runs -> 0 ->> 'started')::timestamptz + interval '24 hours') end,
    'missed_days', (select count(*) from jsonb_array_elements(coalesce(days, '[]'::jsonb)) x where x ->> 'status' = 'missed'),
    'ran_days', (select count(*) from jsonb_array_elements(coalesce(days, '[]'::jsonb)) x where x ->> 'status' = 'ran'));
end $$;

-- ─────────────────────────────── settings ───────────────────────────────
create or replace function public.admin_list_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); sup boolean := private.has_role((select auth.uid()), array['super_admin']);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('key', s.key, 'value', s.value, 'type', jsonb_typeof(s.value), 'is_public', s.is_public,
           'description', s.description, 'updated_at', s.updated_at, 'updated_by', private.handle_of(s.updated_by),
           'editable', s.key not like 'security.%' or sup) order by s.key) from public.app_settings s), '[]'::jsonb);
end $$;

create or replace function public.admin_update_setting(_key text, _value jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); s public.app_settings; num numeric;
begin
  select * into s from public.app_settings where key = _key for update;
  if s.key is null then raise exception 'setting not found' using errcode = 'P0002'; end if;
  if _key like 'security.%' then perform private.admin_require(array['super_admin']); end if;
  if _value is null or jsonb_typeof(_value) = 'null' then raise exception 'a value is required' using errcode = '22023'; end if;
  if jsonb_typeof(_value) <> jsonb_typeof(s.value) then
    raise exception 'this setting expects a % value', jsonb_typeof(s.value) using errcode = '22023';
  end if;
  if jsonb_typeof(_value) = 'number' then
    num := (_value #>> '{}')::numeric;
    if num <> trunc(num) or num < 0 or num > 1000000 then raise exception 'enter a whole number between 0 and 1,000,000' using errcode = '22023'; end if;
    if (_key like 'limits.%' or _key like 'media.%' or _key like 'moderation.%' or _key like 'content.%') and num < 1 then
      raise exception 'this setting must be at least 1' using errcode = '22023';
    end if;
    if _key = 'content.max_post_chars' and num > 2200 then raise exception 'cannot exceed 2200 (database constraint on transmissions)' using errcode = '22023'; end if;
  elsif jsonb_typeof(_value) = 'string' and char_length(_value #>> '{}') > 2000 then
    raise exception 'text settings are limited to 2000 characters' using errcode = '22001';
  elsif jsonb_typeof(_value) in ('object', 'array') and octet_length(_value::text) > 8000 then
    raise exception 'value is too large' using errcode = '22001';
  end if;
  if _value = s.value then return jsonb_build_object('ok', true, 'changed', false); end if;
  update public.app_settings set value = _value, updated_by = v, updated_at = now() where key = _key;
  perform private.admin_audit('setting_update', 'setting', _key, jsonb_build_object('old', s.value, 'new', _value));
  return jsonb_build_object('ok', true, 'changed', true, 'key', _key, 'value', _value);
end $$;

-- ─────────────────────────────── audit log ───────────────────────────────
create or replace function public.admin_list_audit(_action text default null, _actor text default null, _target_type text default null,
                                                   _target_id text default null, _from timestamptz default null, _to timestamptz default null,
                                                   _before_id bigint default null, _limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']); aid uuid; act text := nullif(btrim(coalesce(_action, '')), '');
        lim integer := least(greatest(coalesce(_limit, 50), 1), 200); items jsonb; n integer; last_id bigint;
begin
  if nullif(btrim(coalesce(_actor, ''), '@ '), '') is not null then
    select id into aid from public.profiles where lower(handle) = lower(btrim(_actor, '@ '));
    if aid is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null, 'actor_missing', true,
                                                  'actions', coalesce((select jsonb_agg(distinct a.action) from public.admin_audit_log a), '[]'::jsonb)); end if;
  end if;
  with page as (
    select a.* from public.admin_audit_log a
     where (act is null or a.action = act)
       and (aid is null or a.actor_id = aid)
       and (nullif(_target_type, '') is null or a.target_type = _target_type)
       and (nullif(_target_id, '') is null or a.target_id = _target_id)
       and (_from is null or a.created_at >= _from) and (_to is null or a.created_at < _to)
       and (_before_id is null or a.id < _before_id)
     order by a.id desc limit lim
  )
  select jsonb_agg(jsonb_build_object('id', a.id, 'created_at', a.created_at, 'action', a.action, 'target_type', a.target_type,
           'target_id', a.target_id, 'details', a.details, 'result', a.result, 'actor_roles', to_jsonb(a.actor_roles),
           'actor', coalesce(private.admin_profile_mini(a.actor_id), jsonb_build_object('handle', a.details ->> 'actor_handle', 'deleted', true)))
           order by a.id desc), count(*), min(a.id)
    into items, n, last_id from page a;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(x.action order by x.action) from (select distinct a.action from public.admin_audit_log a) x), '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('before_id', last_id) end);
end $$;

-- ─────────────────────────────── grants ───────────────────────────────
-- Private helpers are only reached from the SECURITY DEFINER functions above.
revoke all on function private.try_uuid(text), private.like_escape(text), private.staff_roles(uuid), private.admin_require(text[]),
  private.admin_audit(text, text, text, jsonb, text), private.effective_status(text, timestamptz), private.user_type_match(boolean, boolean, text),
  private.admin_reason(text, boolean), private.admin_profile_mini(uuid), private.admin_note_list(text, text),
  private.admin_actions_for(text, text[], integer), private.admin_report_target(text, text), private.admin_report_subject(public.reports),
  private.admin_content_json(public.transmissions), private.admin_apply_account(uuid, text, integer, text, uuid, boolean),
  private.admin_apply_content(uuid, text, text, uuid, boolean), private.admin_report_json(public.reports),
  private.admin_community_json(public.communities)
from public, anon, authenticated;

revoke all on function
  public.admin_session(), public.admin_dashboard(date, date, text),
  public.admin_list_users(text, text, boolean, timestamptz, uuid, integer), public.admin_get_user(uuid), public.admin_reveal_email(uuid),
  public.admin_set_account_status(uuid, text, integer, text), public.admin_set_test_account(uuid, boolean),
  public.admin_update_profile(uuid, text, text, text), public.admin_set_rank(uuid, integer, integer), public.admin_set_role(uuid, text, boolean),
  public.admin_delete_user(uuid, text), public.admin_add_note(text, text, text),
  public.admin_list_content(text, text, text, timestamptz, timestamptz, timestamptz, uuid, integer), public.admin_get_content(uuid),
  public.admin_moderate_content(uuid, text, text, uuid),
  public.admin_list_reports(text, integer, text, text, integer, integer), public.admin_get_report(uuid), public.admin_assign_report(uuid, uuid),
  public.admin_resolve_report(uuid, text, text, boolean, integer, boolean), public.admin_dismiss_report(uuid, text, boolean),
  public.admin_list_appeals(text, integer, integer), public.admin_decide_appeal(uuid, text, text),
  public.admin_list_communities(text, text, integer, integer), public.admin_get_community(uuid),
  public.admin_moderate_community(uuid, text, text), public.admin_transfer_community(uuid, uuid, text),
  public.admin_list_demo_profiles(text, integer, integer), public.admin_automation_health(integer),
  public.admin_list_settings(), public.admin_update_setting(text, jsonb),
  public.admin_list_audit(text, text, text, text, timestamptz, timestamptz, bigint, integer)
from public, anon;

grant execute on function
  public.admin_session(), public.admin_dashboard(date, date, text),
  public.admin_list_users(text, text, boolean, timestamptz, uuid, integer), public.admin_get_user(uuid), public.admin_reveal_email(uuid),
  public.admin_set_account_status(uuid, text, integer, text), public.admin_set_test_account(uuid, boolean),
  public.admin_update_profile(uuid, text, text, text), public.admin_set_rank(uuid, integer, integer), public.admin_set_role(uuid, text, boolean),
  public.admin_delete_user(uuid, text), public.admin_add_note(text, text, text),
  public.admin_list_content(text, text, text, timestamptz, timestamptz, timestamptz, uuid, integer), public.admin_get_content(uuid),
  public.admin_moderate_content(uuid, text, text, uuid),
  public.admin_list_reports(text, integer, text, text, integer, integer), public.admin_get_report(uuid), public.admin_assign_report(uuid, uuid),
  public.admin_resolve_report(uuid, text, text, boolean, integer, boolean), public.admin_dismiss_report(uuid, text, boolean),
  public.admin_list_appeals(text, integer, integer), public.admin_decide_appeal(uuid, text, text),
  public.admin_list_communities(text, text, integer, integer), public.admin_get_community(uuid),
  public.admin_moderate_community(uuid, text, text), public.admin_transfer_community(uuid, uuid, text),
  public.admin_list_demo_profiles(text, integer, integer), public.admin_automation_health(integer),
  public.admin_list_settings(), public.admin_update_setting(text, jsonb),
  public.admin_list_audit(text, text, text, text, timestamptz, timestamptz, bigint, integer)
to authenticated;

-- Tag every console RPC so tests (and reviewers) can enumerate them.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and p.proname <> 'admin_review_campaign'
              and p.prosecdef loop
    execute format('comment on function %s is %L', f.sig, 'admin-console: staff RPC (' || f.proname || '); checks private.admin_require first');
  end loop;
end $$;
