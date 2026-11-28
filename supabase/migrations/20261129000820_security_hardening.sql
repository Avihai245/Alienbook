-- 000820 — Security hardening, phase A (backward compatible with the current production site).
-- Fixes from docs/reports/security-review.md. Phase-B items that would break the current site (revoking legacy
-- RPCs/tables it may still call, direct conversation inserts, storage listing) are in 000910.
--   C-1  DMs: a direct conversation holds exactly its two parties (dm_key parties when set); start_conversation
--        never returns a conversation whose members are not exactly the pair; direct inserts cannot set dm_key
--        or timestamps and are rate-limited (M-9); declined requests cannot be re-sent through new conversations.
--   H-1  Staff MFA: an aal2 session only counts when every verified factor of the staff account is approved
--        (factors verified when a role is granted are approved automatically; later ones need a super_admin).
--   H-2  Reports: the reporter must be able to see the target; only established accounts count towards
--        auto-hide; staff-authored posts are never auto-hidden.
--   M-1  Rate limits count attempts (append-only private.rate_events), so delete-and-repeat no longer resets them.
--   M-5  link_previews readable only through post_json (SECURITY DEFINER).
--   M-6  Soul Match profiles readable by their owner only (cards come from dating_deck/dating_matches);
--        likes must be mutually compatible.
--   M-7  Community bans apply to replies; restricted/private communities require membership to reply.
--   M-9  Blocks are enforced in every conversation type.
--   M-10 Community moderators can only restore removals made by community moderators (moderation_scope).
--   L-3  Quote notifications only when the quoted author can see the quote.   L-4 URLs validated on edit.
--   Hashtags: any script incl. combining marks (vowel points, Devanagari matras), not glued to a word, '&#' or '/#'.
--   L-5  onboarding_complete cannot be switched back off by the client.   L-8 votes fixed once a poll closes.
--   L-9  Control/format characters stripped from display names.   L-10 ad timeseries window clamped; oracle rows bounded.
--   L-11 Deleting a private community hides its posts instead of re-audiencing them to followers.
--   I-1  Editing posts (revisions insert) and create_poll (column privilege) work again.
-- Nothing here deletes or rewrites existing rows except: the new moderation_scope column is null for existing rows.

-- ───────────────────────────── shared helpers ─────────────────────────────
create or replace function private.validate_post_urls(_media text[], _link text) returns void
language plpgsql immutable set search_path = '' as $$
declare u text;
begin
  if coalesce(array_length(_media, 1), 0) > 4 then raise exception 'at most 4 media items per transmission' using errcode = '22023'; end if;
  foreach u in array coalesce(_media, '{}') loop
    if u !~ '^https://' and u !~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?/' then
      raise exception 'media must be an https URL' using errcode = '22023';
    end if;
  end loop;
  if _link is not null and (_link !~* '^https?://[^\s/?#]+' or char_length(_link) > 2048) then
    raise exception 'link must be an http(s) URL' using errcode = '22023';
  end if;
end $$;

create or replace function private.record_revision(_tid uuid, _content text, _media text[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.transmission_revisions (transmission_id, content, media_urls) values (_tid, _content, _media);
$$;
revoke execute on function private.record_revision(uuid, text, text[]) from public, anon;
grant execute on function private.record_revision(uuid, text, text[]) to authenticated;

-- Audit rows written by the system (no staff actor) — used for integrity events.
create or replace function private.admin_audit_system(_action text, _target_type text, _target_id text, _details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log (actor_id, actor_roles, action, target_type, target_id, details, result)
  values (null, '{}', _action, _target_type, _target_id, coalesce(_details, '{}'::jsonb), 'ok');
$$;
revoke execute on function private.admin_audit_system(text, text, text, jsonb) from public, anon, authenticated;

-- ───────────────────────────── M-1 rate limits by attempts ─────────────────────────────
create table if not exists private.rate_events (
  user_id uuid not null,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists rate_events_user_kind_at on private.rate_events (user_id, kind, at desc);
revoke all on private.rate_events from public, anon, authenticated;

-- Counts this being's attempts of `kind` in the window. Called from BEFORE triggers it also records the
-- attempt (once per row); called from an RPC pre-check (no trigger) it only counts.
create or replace function private.recent_count(_table text, _uid uuid, _window interval) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare n bigint;
begin
  if _uid is null then return 0; end if;
  select count(*) into n from private.rate_events e where e.user_id = _uid and e.kind = _table and e.at > now() - _window;
  if pg_trigger_depth() > 0 then
    insert into private.rate_events (user_id, kind) values (_uid, _table);
    if random() < 0.02 then delete from private.rate_events e where e.user_id = _uid and e.at < now() - interval '2 days'; end if;
  end if;
  return n;
end $$;

-- ───────────────────────────── C-1 / M-9 conversation integrity ─────────────────────────────
create or replace function private.conversations_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  -- direct inserts (the current production site) cannot claim a pair key or forge timestamps
  new.dm_key := null; new.created_at := now(); new.last_message_at := now();
  if new.created_by is distinct from (select auth.uid()) then raise exception 'conversations are created as yourself' using errcode = '42501'; end if;
  if not private.is_active_user(new.created_by) then raise exception 'account is not allowed to message right now' using errcode = '42501'; end if;
  perform private.rate_limit('conversations', private.recent_count('conversations', new.created_by, interval '1 day'),
                             private.setting_int('limits.conversations_per_day', 40));
  return new;
end $$;
drop trigger if exists conversations_guard on public.conversations;
create trigger conversations_guard before insert on public.conversations for each row execute function private.conversations_guard();

-- Runs for every writer (also start_conversation). A 'dm' has exactly two members, one of them its creator,
-- and both named in dm_key when it is set.
create or replace function private.conversation_members_integrity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; others uuid[];
begin
  select id, type, created_by, dm_key into c from public.conversations where id = new.conversation_id for update;
  if c.id is null then return new; end if;
  if c.type = 'dm' then
    select coalesce(array_agg(m.user_id), '{}') into others from public.conversation_members m
     where m.conversation_id = c.id and m.user_id <> new.user_id;
    if cardinality(others) >= 2 then
      raise exception 'a direct conversation has exactly two members' using errcode = '42501';
    end if;
    if c.dm_key is not null and not (new.user_id::text = any (string_to_array(c.dm_key, ':'))) then
      raise exception 'this being is not part of this direct conversation' using errcode = '42501';
    end if;
    if cardinality(others) = 1 and c.created_by <> new.user_id and c.created_by <> others[1] then
      raise exception 'a direct conversation includes its creator' using errcode = '42501';
    end if;
  end if;
  -- (SECURITY DEFINER: current_user is the owner here, so callers are identified by their JWT)
  if (select auth.uid()) is not null and new.user_id <> c.created_by and exists (
       select 1 from public.conversation_members m join public.conversations x on x.id = m.conversation_id
        where m.user_id = new.user_id and m.request_state = 'declined' and x.created_by = c.created_by) then
    raise exception 'this being declined your message request' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists conversation_members_integrity on public.conversation_members;
create trigger conversation_members_integrity before insert on public.conversation_members
  for each row execute function private.conversation_members_integrity();

-- Blocks hold in every conversation type (previously only 'dm').
create or replace function private.messages_block_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;   -- database owner / system writes
  if exists (select 1 from public.conversation_members cm where cm.conversation_id = new.conversation_id
              and cm.user_id <> new.sender_id and private.is_blocked_pair(new.sender_id, cm.user_id)) then
    raise exception 'you cannot message this being' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists messages_block_guard on public.messages;
create trigger messages_block_guard before insert on public.messages for each row execute function private.messages_block_guard();


-- ───────────────────────────── H-1 staff factor approval ─────────────────────────────
create table if not exists private.staff_factor_approvals (
  factor_id uuid primary key,
  user_id uuid not null,
  approved_by uuid,
  approved_at timestamptz not null default now()
);
revoke all on private.staff_factor_approvals from public, anon, authenticated;

-- True when the being has at least one approved verified factor and no unapproved verified factor.
create or replace function private.staff_factors_ok(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _uid is not null
     and exists (select 1 from auth.mfa_factors f join private.staff_factor_approvals a on a.factor_id = f.id
                  where f.user_id = _uid and a.user_id = _uid and f.status = 'verified')
     and not exists (select 1 from auth.mfa_factors f
                      where f.user_id = _uid and f.status = 'verified'
                        and not exists (select 1 from private.staff_factor_approvals a where a.factor_id = f.id));
$$;
revoke execute on function private.staff_factors_ok(uuid) from public;
grant execute on function private.staff_factors_ok(uuid) to anon, authenticated, service_role;

create or replace function private.mfa_ok() returns boolean
language sql stable set search_path = '' as $$
  select not private.setting_bool('security.require_staff_mfa', true)
      or (coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' and private.staff_factors_ok((select auth.uid())));
$$;

create or replace function private.admin_require(_roles text[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if private.is_staff(_roles) then return v; end if;
  if v is not null and private.has_role(v, _roles) then
    if coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2' then
      raise exception 'mfa_required: a new authenticator on this staff account is waiting for super admin approval' using errcode = '42501';
    end if;
    raise exception 'mfa_required: verify your second factor (aal2) to use staff tools' using errcode = '42501';
  end if;
  raise exception 'permission denied: this needs a staff role' using errcode = '42501';
end $$;

-- Granting a staff role approves the factors the being has verified at that moment.
create or replace function private.user_roles_approve_factors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.staff_factor_approvals (factor_id, user_id, approved_by)
  select f.id, f.user_id, (select auth.uid()) from auth.mfa_factors f where f.user_id = new.user_id and f.status = 'verified'
  on conflict (factor_id) do nothing;
  return null;
end $$;
drop trigger if exists user_roles_approve_factors on public.user_roles;
create trigger user_roles_approve_factors after insert on public.user_roles for each row execute function private.user_roles_approve_factors();

-- Super admin approves (or re-approves after re-enrolment) a staff member's current verified factors.
create or replace function public.admin_approve_staff_factors(_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin']); n integer;
begin
  if _id = v then raise exception 'another super admin must approve your authenticators' using errcode = '42501'; end if;
  if cardinality(private.staff_roles(_id)) = 0 then raise exception 'this being has no staff role' using errcode = '22023'; end if;
  insert into private.staff_factor_approvals (factor_id, user_id, approved_by)
  select f.id, f.user_id, v from auth.mfa_factors f where f.user_id = _id and f.status = 'verified'
  on conflict (factor_id) do nothing;
  get diagnostics n = row_count;
  perform private.admin_audit('staff_factor_approve', 'profile', _id::text, jsonb_build_object('handle', private.handle_of(_id), 'approved', n));
  return jsonb_build_object('ok', true, 'approved', n);
end $$;
revoke execute on function public.admin_approve_staff_factors(uuid) from public, anon;
grant execute on function public.admin_approve_staff_factors(uuid) to authenticated;
comment on function public.admin_approve_staff_factors(uuid) is 'admin-console: super_admin approves a staff member''s verified authenticators (H-1)';

-- ───────────────────────────── H-2 reports ─────────────────────────────
create or replace function private.reports_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare tid uuid;
begin
  if private.is_trusted() then return new; end if;
  new.status := 'open'; new.created_at := now(); new.assigned_to := null; new.resolved_by := null; new.resolved_at := null; new.resolution := null;
  if new.reporter_id is distinct from (select auth.uid()) then raise exception 'reports are filed as yourself' using errcode = '42501'; end if;
  if not private.is_active_user(new.reporter_id) then raise exception 'account is not allowed to report right now' using errcode = '42501'; end if;
  perform private.rate_limit('reports', private.recent_count('reports', new.reporter_id, interval '1 day'), private.setting_int('limits.reports_per_day', 30));
  if new.reason !~ '^(spam|harassment|hate|violence|self_harm|sexual|misinformation|impersonation|copyright|privacy|scam|other)$' then
    raise exception 'unknown report reason' using errcode = '22023';
  end if;
  if new.details is not null and char_length(new.details) > 2000 then raise exception 'details are limited to 2000 characters' using errcode = '22001'; end if;
  -- The target must exist and be visible to the reporter (same error either way: no existence oracle).
  begin tid := new.target_id::uuid; exception when others then tid := null; end;
  if new.target_type in ('transmission', 'comment') then
    if tid is null or not private.can_view_transmission(tid, new.reporter_id) then
      raise exception 'report target not found' using errcode = '22023';
    end if;
  elsif new.target_type = 'profile' then
    if tid is null or not exists (select 1 from public.profiles p where p.id = tid) then
      raise exception 'report target not found' using errcode = '22023';
    end if;
  elsif new.target_type = 'community' then
    if not exists (select 1 from public.communities c where c.id::text = new.target_id or c.slug = new.target_id) then
      raise exception 'report target not found' using errcode = '22023';
    end if;
  end if;
  new.priority := case when new.reason in ('violence','self_harm','sexual') then 1 when new.reason in ('harassment','hate','impersonation','privacy') then 2 else 3 end;
  return new;
end $$;

-- An "established" reporter: account older than moderation.reporter_min_age_hours (default 72), confirmed
-- email, active. Only they count towards auto-hide; staff-authored posts always wait for a human.
create or replace function private.is_established_reporter(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = _uid and not p.is_demo
       and p.created_at < now() - make_interval(hours => private.setting_int('moderation.reporter_min_age_hours', 72))
       and u.email_confirmed_at is not null)
    and private.is_active_user(_uid);
$$;

create or replace function private.reports_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tid uuid; n int; owner uuid;
begin
  if new.target_type in ('transmission','comment') then
    begin tid := new.target_id::uuid; exception when others then return null; end;
    select author_id into owner from public.transmissions where id = tid;
    update public.reports set target_owner_id = owner where id = new.id;
    select count(distinct r.reporter_id) into n from public.reports r
     where r.target_type in ('transmission','comment') and r.target_id = new.target_id and r.status in ('open','reviewing')
       and private.is_established_reporter(r.reporter_id);
    if n >= private.setting_int('moderation.auto_hide_reports', 3)
       and cardinality(private.staff_roles(owner)) = 0 then
      update public.transmissions set moderation_state = 'hidden', moderated_at = now(), moderation_reason = 'auto-hidden pending review'
       where id = tid and moderation_state = 'visible';
      if found then
        insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, report_id)
        values (null, 'transmission', new.target_id, 'auto_hide', 'reached report threshold', new.id);
      end if;
    end if;
  elsif new.target_type = 'profile' then
    begin update public.reports set target_owner_id = new.target_id::uuid where id = new.id; exception when others then null; end;
  end if;
  return null;
end $$;

-- ───────────────────────────── M-5 link preview cache ─────────────────────────────
revoke select on public.link_previews from anon, authenticated;

-- ───────────────────────────── M-6 Soul Match ─────────────────────────────
drop policy if exists "dating_profiles: own or visible match pool" on public.dating_profiles;
drop policy if exists "dating_profiles: own read" on public.dating_profiles;
create policy "dating_profiles: own read" on public.dating_profiles for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.dating_compatible(_a uuid, _b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dating_profiles me join public.dating_profiles d on d.user_id = _b
     where me.user_id = _a and me.visible and d.visible
       and (me.show_me = 'everyone' or (me.show_me = 'women' and d.identity = 'woman') or (me.show_me = 'men' and d.identity = 'man'))
       and (d.show_me = 'everyone' or (d.show_me = 'women' and me.identity = 'woman') or (d.show_me = 'men' and me.identity = 'man')))
    and private.dating_visible_to(_b, _a);
$$;
create or replace function private.dating_likes_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    if not private.dating_compatible(new.liker, new.likee) then
      raise exception 'this profile is not in your Soul Match deck' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists dating_likes_guard on public.dating_likes;
create trigger dating_likes_guard before insert on public.dating_likes for each row execute function private.dating_likes_guard();

-- ───────────────────────────── M-10 moderation scope ─────────────────────────────
alter table public.transmissions add column if not exists moderation_scope text
  check (moderation_scope is null or moderation_scope in ('community', 'platform'));

create or replace function private.transmissions_moderation_scope() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); staff boolean;
begin
  if new.moderation_state is not distinct from old.moderation_state then return new; end if;
  staff := actor is null or cardinality(private.staff_roles(actor)) > 0;   -- no JWT: database owner / automation
  if old.moderation_state <> 'visible' and new.moderation_state = 'visible'
     and coalesce(old.moderation_scope, 'platform') = 'platform' and not staff then
    raise exception 'only Trust & Safety can restore this transmission' using errcode = '42501';
  end if;
  if new.moderation_state = 'visible' then
    new.moderation_scope := null;
  elsif not staff and coalesce(new.moderation_reason, '') like 'community: %'
        and new.community_id is not null and public.is_community_mod(new.community_id, actor) then
    new.moderation_scope := 'community';
  else
    new.moderation_scope := 'platform';
  end if;
  return new;
end $$;
drop trigger if exists transmissions_moderation_scope on public.transmissions;
create trigger transmissions_moderation_scope before update of moderation_state on public.transmissions
  for each row execute function private.transmissions_moderation_scope();

-- ───────────────────────────── L-5 / L-9 profiles ─────────────────────────────
create or replace function private.profiles_sanitize() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- strip control, zero-width and bidi-override characters (impersonation / spoofing)
  if new.display_name is not null then
    new.display_name := btrim(regexp_replace(new.display_name, '[\u0001-\u001F\u007F-\u009F­​-‏‪-‮⁠-⁤⁦-⁩﻿]', '', 'g'));
  end if;
  if tg_op = 'UPDATE' and current_user in ('anon', 'authenticated') and old.onboarding_complete and not new.onboarding_complete then
    new.onboarding_complete := true;
  end if;
  return new;
end $$;
-- name sorts before profiles_before_update so the sticky flag is seen by the handle throttle
drop trigger if exists profiles_a_sanitize on public.profiles;
create trigger profiles_a_sanitize before insert or update on public.profiles for each row execute function private.profiles_sanitize();

-- ───────────────────────────── L-8 polls ─────────────────────────────
drop policy if exists "Users clear poll votes" on public.poll_votes;
create policy "Users clear poll votes" on public.poll_votes for delete to authenticated
  using ((select auth.uid()) = user_id
         and exists (select 1 from public.polls p where p.id = poll_id and (p.closes_at is null or p.closes_at > now())));

-- ───────────────────────────── L-10 bounded legacy tables ─────────────────────────────
alter table public.oracle_messages drop constraint if exists oracle_messages_content_len;
alter table public.oracle_messages add constraint oracle_messages_content_len check (char_length(content) <= 8000) not valid;
create or replace function private.oracle_messages_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then new.role := 'user'; new.created_at := now(); end if;
  return new;
end $$;
drop trigger if exists oracle_messages_guard on public.oracle_messages;
create trigger oracle_messages_guard before insert on public.oracle_messages for each row execute function private.oracle_messages_guard();

-- ───────────────────────────── hashtags in every script ─────────────────────────────
-- The trigger below extracts tags in any script (incl. combining marks); the old ASCII-only check would have
-- rejected the whole post. Existing rows (ASCII) satisfy the new rule.
alter table public.transmission_hashtags drop constraint if exists transmission_hashtags_tag_check;
alter table public.transmission_hashtags add constraint transmission_hashtags_tag_check
  check (char_length(tag) between 1 and 50 and tag = lower(tag) and tag !~ '[[:space:]#@/&]');

-- ───────────────────────────── L-11 deleting a private community ─────────────────────────────
create or replace function private.communities_before_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'private' then
    -- keep the posts (authors still see their own) but never widen their audience
    update public.transmissions set moderation_state = 'removed', moderated_at = now(),
           moderation_reason = 'community: the private community was deleted'
     where community_id = old.id and moderation_state = 'visible';
  end if;
  return old;
end $$;

-- ───────────────────────────── triggers re-defined from 000200 (patched) ─────────────────────────────
create or replace function private.transmissions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare par record; lim integer; u text;
begin
  -- Thread structure is derived for every writer, including the automation.
  if new.parent_id is not null then
    select id, root_id, root_author_id, author_id, visibility, community_id, deleted_at, moderation_state
      into par from public.transmissions where id = new.parent_id;
    if not found then raise exception 'parent transmission not found or not visible' using errcode = '23503'; end if;
    new.root_id := coalesce(par.root_id, par.id);
    new.root_author_id := coalesce(par.root_author_id, par.author_id);
    new.visibility := par.visibility;
    new.community_id := par.community_id;
  else
    new.root_id := null;
    new.root_author_id := new.author_id;
  end if;

  if private.is_trusted() then
    return new;
  end if;

  -- Browser writes: server owns timestamps, counters and moderation fields.
  new.created_at := now();
  new.inserted_at := now();
  new.resonate_count := 0; new.activate_count := 0; new.transmit_count := 0;
  new.codex_count := 0; new.dissonance_count := 0; new.reply_count := 0;
  new.pinned := false; new.edited_at := null; new.edit_count := 0; new.deleted_at := null;
  new.moderation_state := 'visible'; new.moderated_at := null; new.moderated_by := null; new.moderation_reason := null;
  new.content := coalesce(new.content, '');

  if new.author_id is distinct from (select auth.uid()) then
    raise exception 'author must be the signed-in user' using errcode = '42501';
  end if;
  if not private.is_active_user(new.author_id) then
    raise exception 'account is not allowed to post right now' using errcode = '42501';
  end if;
  if char_length(btrim(new.content)) = 0 and coalesce(array_length(new.media_urls, 1), 0) = 0 and new.quote_of is null then
    raise exception 'a transmission needs text, media or a quote' using errcode = '22023';
  end if;
  if char_length(new.content) > private.setting_int('content.max_post_chars', 2200) then
    raise exception 'transmission is too long' using errcode = '22001';
  end if;
  if coalesce(array_length(new.media_urls, 1), 0) > 4 then
    raise exception 'at most 4 media items per transmission' using errcode = '22023';
  end if;
  perform private.validate_post_urls(new.media_urls, new.link_url);
  if new.quote_of is not null and not private.can_view_transmission(new.quote_of, new.author_id) then
    raise exception 'quoted transmission not found' using errcode = '23503';
  end if;
  if new.is_burst then
    new.expires_at := least(coalesce(new.expires_at, now() + interval '24 hours'), now() + interval '7 days');
  else
    new.expires_at := null;
  end if;

  if new.parent_id is null then
    lim := private.setting_int('limits.posts_per_hour', 30);
    perform private.rate_limit('posts', private.recent_count('posts', new.author_id, interval '1 hour'), lim);
  else
    lim := private.setting_int('limits.replies_per_hour', 120);
    perform private.rate_limit('replies', private.recent_count('replies', new.author_id, interval '1 hour'), lim);
    if par.deleted_at is not null or par.moderation_state <> 'visible' then
      raise exception 'this transmission no longer accepts replies' using errcode = '42501';
    end if;
    -- Respect the root author's reply setting (privacy_settings.who_can_reply).
    u := private.who_can(new.root_author_id, 'reply');
    if u is not null and new.author_id <> new.root_author_id then
      if u = 'nobody' then raise exception 'replies are turned off for this transmission' using errcode = '42501'; end if;
      if u in ('following', 'followed') and not private.follows(new.root_author_id, new.author_id) then
        raise exception 'only beings this author follows can reply' using errcode = '42501';
      end if;
    end if;
  end if;
  if new.community_id is not null then
    -- bans apply to posts and replies; membership is required for posts, and for replies in
    -- restricted/private communities (public communities accept replies from anyone, like threads elsewhere)
    if private.is_community_banned(new.community_id, new.author_id) then
      raise exception 'you are banned from this community' using errcode = '42501';
    end if;
    if not private.is_community_member(new.community_id, new.author_id)
       and (new.parent_id is null
            or exists (select 1 from public.communities c where c.id = new.community_id and c.visibility in ('restricted', 'private'))) then
      raise exception 'join the community to post in it' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function private.transmissions_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if old.deleted_at is not null then raise exception 'deleted transmissions cannot be edited' using errcode = '42501'; end if;
  if new.content is distinct from old.content or new.media_urls is distinct from old.media_urls then
    if old.created_at < now() - make_interval(hours => private.setting_int('content.edit_window_hours', 24)) then
      raise exception 'the edit window for this transmission has closed' using errcode = '42501';
    end if;
    if old.edit_count >= 10 then raise exception 'edit limit reached' using errcode = '42501'; end if;
    if char_length(btrim(coalesce(new.content, ''))) = 0 and coalesce(array_length(new.media_urls, 1), 0) = 0 then
      raise exception 'a transmission needs text or media' using errcode = '22023';
    end if;
    if char_length(coalesce(new.content, '')) > private.setting_int('content.max_post_chars', 2200) then
      raise exception 'transmission is too long' using errcode = '22001';
    end if;
    perform private.record_revision(old.id, old.content, coalesce(old.media_urls, '{}'));
    new.edited_at := now();
    new.edit_count := old.edit_count + 1;
  end if;
  if new.media_urls is distinct from old.media_urls or new.link_url is distinct from old.link_url then
    perform private.validate_post_urls(new.media_urls, new.link_url);
  end if;
  if new.visibility is distinct from old.visibility and old.parent_id is not null then
    raise exception 'replies follow the audience of the original transmission' using errcode = '42501';
  end if;
  if new.pinned and not old.pinned and old.parent_id is not null then
    raise exception 'only top-level transmissions can be pinned' using errcode = '22023';
  end if;
  return new;
end $$;

create or replace function private.transmissions_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare par record; m text; mid uuid; author_demo boolean; who text;
begin
  select is_demo into author_demo from public.profiles where id = new.author_id;

  if new.parent_id is not null then
    update public.transmissions set reply_count = reply_count + 1 where id = new.parent_id
      returning author_id, parent_id into par;
    perform private.notify(par.author_id, new.author_id,
      case when par.parent_id is null then 'comment' else 'reply' end,
      'transmission', new.id,
      jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'parent_id', new.parent_id,
                         'root_id', new.root_id, 'excerpt', left(new.content, 140)),
      null);
  else
    update public.profiles set posts_count = posts_count + 1 where id = new.author_id and private.not_deleting(new.author_id);
  end if;

  if new.quote_of is not null
     and private.can_view_transmission(new.id, (select author_id from public.transmissions where id = new.quote_of)) then
    perform private.notify((select author_id from public.transmissions where id = new.quote_of), new.author_id, 'quote',
      'transmission', new.id, jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)), null);
  end if;

  insert into public.transmission_hashtags (transmission_id, tag, created_at)
  select new.id, left(lower(x[2]), 50), new.created_at from regexp_matches(new.content, '(^|[^[:alnum:]_&/̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯])#([[:alnum:]_̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯]{1,50})', 'g') x
  on conflict do nothing;

  for m in select distinct lower(x[1]) from regexp_matches(new.content, '@([A-Za-z0-9_]{2,30})', 'g') x limit 10 loop
    select p.id into mid from public.profiles p where lower(p.handle) = m;
    continue when mid is null or mid = new.author_id;
    who := private.who_can(mid, 'mention');
    continue when who = 'nobody' or (who in ('following','followed') and not private.follows(mid, new.author_id));
    insert into public.mentions (transmission_id, mentioned_id) values (new.id, mid) on conflict do nothing;
    if private.can_view_transmission(new.id, mid) then
      perform private.notify(mid, new.author_id, 'mention', 'transmission', new.id,
        jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)),
        'mention:' || new.id);
    end if;
  end loop;

  if not coalesce(author_demo, false) then perform private.touch_activity(new.author_id); end if;
  return null;
end $$;

-- start_conversation from 000400 with the member-set check
create or replace function public.start_conversation(_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); key text; cid uuid; dm text; state text;
begin
  if v is null then raise exception 'sign in to message' using errcode = '28000'; end if;
  if _other = v then raise exception 'you cannot message yourself' using errcode = '22023'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to message right now' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = _other and not is_demo) then
    raise exception 'this being cannot receive messages' using errcode = '42501';
  end if;
  if private.is_blocked_pair(v, _other) then raise exception 'you cannot message this being' using errcode = '42501'; end if;
  key := least(v::text, _other::text) || ':' || greatest(v::text, _other::text);
  select id into cid from public.conversations where dm_key = key for update;
  if cid is not null then
    if (select type from public.conversations where id = cid) = 'dm'
       and (select array_agg(user_id order by user_id) from public.conversation_members where conversation_id = cid)
           = (select array_agg(x order by x) from unnest(array[v, _other]) x) then
      return cid;
    end if;
    -- A conversation squatted on this pair's key (created before 000820) is detached, never reused.
    update public.conversations set dm_key = null where id = cid;
    perform private.admin_audit_system('dm_key_detached', 'conversation', cid::text, jsonb_build_object('reason', 'member set did not match the pair'));
    cid := null;
  end if;
  dm := coalesce(private.who_can(_other, 'dm'), 'everyone');
  if dm = 'nobody' then raise exception 'this being does not accept messages' using errcode = '42501'; end if;
  if dm in ('following','followed') and not private.follows(_other, v) then
    raise exception 'this being only accepts messages from beings they follow' using errcode = '42501';
  end if;
  state := case when private.follows(_other, v) then 'accepted' else 'pending' end;
  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id, request_state) values (cid, v, 'accepted'), (cid, _other, state);
  return cid;
end $$;

-- create_poll from 000400 as SECURITY DEFINER
create or replace function public.create_poll(_tid uuid, _options text[], _closes_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare pid uuid; i integer;
begin
  if not exists (select 1 from public.transmissions where id = _tid and author_id = (select auth.uid())) then
    raise exception 'only the author can attach a poll' using errcode = '42501';
  end if;
  if exists (select 1 from public.polls where transmission_id = _tid) then raise exception 'this transmission already has a poll' using errcode = '23505'; end if;
  if exists (select 1 from unnest(_options) o where char_length(btrim(coalesce(o, ''))) = 0) then raise exception 'poll options cannot be empty' using errcode = '22023'; end if;
  if array_length(_options, 1) not between 2 and 4 then raise exception 'polls have 2–4 options' using errcode = '22023'; end if;
  insert into public.polls (transmission_id, closes_at) values (_tid, least(coalesce(_closes_at, now() + interval '1 day'), now() + interval '7 days')) returning id into pid;
  for i in 1 .. array_length(_options, 1) loop
    insert into public.poll_options (poll_id, position, label) values (pid, i - 1, left(btrim(_options[i]), 80));
  end loop;
  update public.transmissions set post_type = 'poll' where id = _tid;
  return pid;
end $$;

-- ad_campaign_timeseries (production function) with the window clamped to 90 days
CREATE OR REPLACE FUNCTION public.ad_campaign_timeseries(_campaign uuid, _days integer DEFAULT 14)
 RETURNS TABLE(day date, impressions bigint, clicks bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = (select auth.uid()) or public.is_admin((select auth.uid())))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  with days as (
    select generate_series(
      (current_date - (least(greatest(_days, 1), 90) - 1)),
      current_date,
      interval '1 day'
    )::date as day
  )
  select d.day,
    (select count(*) from public.ad_impressions i
       where i.campaign_id = _campaign and i.created_at::date = d.day),
    (select count(*) from public.ad_clicks k
       where k.campaign_id = _campaign and k.created_at::date = d.day)
  from days d
  order by d.day;
end;
$function$
;
