-- Support desk (Phase 2). Written against the schema after 20261129000910.
--
-- What this adds
--   Tables   public.support_tickets, public.support_messages, public.support_macros
--   Settings limits.support_tickets_per_day, limits.support_messages_per_hour, support.reopen_days,
--            support.first_response_target_hours
--   Requester API (authenticated beings, SECURITY DEFINER, checks auth.uid()):
--            support_create_ticket, support_my_tickets, support_get_ticket, support_reply,
--            support_close_ticket, support_reopen_ticket, support_rate_ticket
--   Staff API ("admin-console:" convention: admin_require first, audited, anon revoked):
--            admin_support_list, admin_support_get, admin_support_assign, admin_support_reply,
--            admin_support_note, admin_support_update, admin_support_staff, admin_support_stats,
--            admin_support_macros, admin_support_save_macro, admin_support_delete_macro
--
-- Access model (all enforced here, the UI only mirrors it)
--   * The three tables have RLS enabled and NO privileges for anon/authenticated: every read and write
--     goes through the functions below. The SELECT policies exist as a second lock should a grant ever
--     be added: a requester could then see only their own tickets and only non-internal messages.
--   * Internal notes and internal events (assignment, priority, category, rating) are rows with
--     internal = true. The requester functions filter them out and never return staff-only ticket
--     fields (priority, assignee, waiting_since, first_response_at, reopened_count) or staff identities.
--   * Advertiser tickets: when the context carries a business_id the requester must be a member of that
--     business (public.is_business_member(uuid), owned by the Business workstream; looked up with
--     to_regprocedure so this file works whether or not that migration is applied — without it,
--     business context is refused). Current members of that business may read the ticket and reply to
--     it ("member"); closing, reopening and rating stay with the requester, and only the requester is
--     notified. Membership is checked on every call, so leaving the business ends the access. The
--     requester keeps access to their own ticket.
--   * Staff: super_admin, admin and support work every category. Moderators work the categories
--     'safety' and 'content' only (they decide on reports and content). Analysts get the aggregate
--     admin_support_stats() and nothing else. Staff MFA (aal2 + approved factors) applies through
--     private.admin_require like every other console function.
--   * Privacy: the staff ticket view returns a minimal requester card (no email, no sign-in data, no
--     direct messages). The email stays behind the existing audited admin_reveal_email.
--   * Audit: ticket views (once per agent/ticket per 30 minutes), assignment, replies, notes, updates
--     and macro changes are written with private.admin_audit. Audit rows never contain message text.
--   * Text is plain text. Subjects are single-line with tag-like sequences removed; message bodies are
--     stored as typed (control and bidi-override characters removed) and are never rendered as HTML.
--   * Notifications: staff replies and status changes notify the requester through private.notify
--     (type 'system', payload.ticket_id). Email delivery does not exist (no provider connected).
--
-- Status machine
--   open     waiting on staff (new request, requester replied, reopened)
--   pending  staff answered, waiting on the requester
--   resolved staff marked it solved; the requester can rate, close, or reopen within support.reopen_days
--   closed   final (requester closed it, or staff closed it); reopen within support.reopen_days

-- ───────────────────────── settings ─────────────────────────
insert into public.app_settings (key, value, is_public, description) values
  ('limits.support_tickets_per_day', '5', false, 'Rate limit: new support requests per user per day'),
  ('limits.support_messages_per_hour', '30', false, 'Rate limit: replies on support requests per user per hour'),
  ('support.reopen_days', '14', false, 'Days after a support request is resolved or closed during which the requester can reopen it'),
  ('support.first_response_target_hours', '24', false, 'Internal target for the first staff reply on a support request (drives the "overdue" filter; never promised to users)')
on conflict (key) do nothing;

-- ───────────────────────── tables ─────────────────────────
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  requester_id uuid not null references public.profiles(id) on delete cascade,
  business_id uuid,
  category text not null check (category in ('account','safety','content','billing_ads','bug','other')),
  subject text not null check (char_length(subject) between 3 and 140),
  status text not null default 'open' check (status in ('open','pending','resolved','closed')),
  priority smallint not null default 3 check (priority between 1 and 4),
  assignee_id uuid references public.profiles(id) on delete set null,
  context jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  last_staff_reply_at timestamptz,
  waiting_since timestamptz default now(),
  first_response_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  closed_by text check (closed_by in ('requester','staff')),
  reopened_count integer not null default 0,
  requester_seen_at timestamptz not null default now(),
  satisfaction smallint check (satisfaction between 1 and 5),
  satisfaction_comment text check (satisfaction_comment is null or char_length(satisfaction_comment) <= 500),
  rated_at timestamptz
);
comment on table public.support_tickets is 'Support requests. No direct client access: use the support_* / admin_support_* functions.';
comment on column public.support_tickets.waiting_since is 'When the requester started waiting for staff; null while staff waits on the requester or the ticket is done.';

create unique index if not exists uq_support_tickets_number on public.support_tickets (number);
create index if not exists idx_support_tickets_requester on public.support_tickets (requester_id, last_message_at desc, id desc);
create index if not exists idx_support_tickets_business on public.support_tickets (business_id, last_message_at desc, id desc) where business_id is not null;
create index if not exists idx_support_tickets_queue on public.support_tickets (priority, waiting_since) where status in ('open','pending');
create index if not exists idx_support_tickets_status on public.support_tickets (status, last_message_at desc);
create index if not exists idx_support_tickets_assignee on public.support_tickets (assignee_id, status) where assignee_id is not null;
create index if not exists idx_support_tickets_created on public.support_tickets (created_at);
create index if not exists idx_support_tickets_resolved on public.support_tickets (resolved_at) where resolved_at is not null;
create index if not exists idx_support_tickets_rated on public.support_tickets (rated_at) where rated_at is not null;
create index if not exists idx_support_tickets_subject_trgm on public.support_tickets using gin (subject extensions.gin_trgm_ops);

create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_role text not null check (author_role in ('requester','member','staff','system')),
  kind text not null default 'message' check (kind in ('message','note','event')),
  internal boolean not null default false,
  body text check (body is null or char_length(body) between 1 and 5000),
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint support_messages_note_internal check (kind <> 'note' or internal),
  constraint support_messages_internal_staff check (not internal or author_role in ('staff','system')),
  constraint support_messages_body_required check (kind = 'event' or body is not null)
);
comment on table public.support_messages is 'Ticket thread: messages, staff-only notes (internal) and timeline events. No direct client access.';
create index if not exists idx_support_messages_ticket on public.support_messages (ticket_id, created_at, id);
create index if not exists idx_support_messages_author on public.support_messages (author_id) where author_id is not null;

-- Legacy admins (profiles.is_admin) are assignable staff too; this keeps that lookup off a full scan.
create index if not exists idx_profiles_is_admin on public.profiles (id) where is_admin;

create table if not exists public.support_macros (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 80),
  body text not null check (char_length(body) between 1 and 5000),
  category text check (category is null or category in ('account','safety','content','billing_ads','bug','other')),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.support_macros is 'Canned replies written by staff. No direct client access.';

alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
alter table public.support_macros enable row level security;
revoke all on public.support_tickets, public.support_messages, public.support_macros from public, anon, authenticated;
revoke all on sequence public.support_tickets_number_seq from public, anon, authenticated;

-- Second lock (inert while no privilege is granted): own tickets, non-internal messages only.
drop policy if exists "support_tickets: requester reads own" on public.support_tickets;
create policy "support_tickets: requester reads own" on public.support_tickets for select to authenticated
  using (requester_id = (select auth.uid()));
drop policy if exists "support_messages: requester reads public thread" on public.support_messages;
create policy "support_messages: requester reads public thread" on public.support_messages for select to authenticated
  using (not internal and exists (select 1 from public.support_tickets t where t.id = ticket_id and t.requester_id = (select auth.uid())));

-- ───────────────────────── private helpers ─────────────────────────
-- Plain-text cleaner. Single-line (subjects, titles): tag-like sequences and line breaks removed.
create or replace function private.support_clean(_t text, _multiline boolean) returns text
language sql immutable set search_path = '' as $$
  select btrim(case when _multiline then
      regexp_replace(replace(coalesce(_t, ''), E'\r\n', E'\n'),
                     '[\u0001-\u0008\u000B-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]', '', 'g')
    else
      regexp_replace(regexp_replace(regexp_replace(coalesce(_t, ''), '</?[a-zA-Z!][^<>]*>', '', 'g'),
                     '[\u0001-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤⁦-⁩﻿]', ' ', 'g'), '\s+', ' ', 'g')
    end);
$$;

-- Is the caller a member of this business? False when the Business workstream's helper is not installed.
create or replace function private.support_is_member(_business uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare ok boolean := false;
begin
  if _business is null or (select auth.uid()) is null then return false; end if;
  if to_regprocedure('public.is_business_member(uuid)') is null then return false; end if;
  execute 'select public.is_business_member($1)' into ok using _business;
  return coalesce(ok, false);
end $$;

-- 'requester' | 'member' | null for the caller on this ticket.
create or replace function private.support_access(t public.support_tickets) returns text
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null
              when t.requester_id = (select auth.uid()) then 'requester'
              when t.business_id is not null and private.support_is_member(t.business_id) then 'member' end;
$$;

-- Categories a staff member may work: null = all, '{}' = none.
create or replace function private.support_scope(_uid uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when private.has_role(_uid, array['super_admin','admin','support']) then null::text[]
              when private.has_role(_uid, array['moderator']) then array['safety','content']
              else '{}'::text[] end;
$$;

-- Loads (and locks) a ticket for the calling staff member; refuses categories outside their scope.
create or replace function private.support_staff_ticket(_id uuid) returns public.support_tickets
language plpgsql security definer set search_path = '' as $$
declare t public.support_tickets; scope text[] := private.support_scope((select auth.uid()));
begin
  select * into t from public.support_tickets where id = _id for update;
  if t.id is null then raise exception 'support request not found' using errcode = 'P0002'; end if;
  if scope is not null and not (t.category = any(scope)) then
    raise exception 'permission denied: moderators handle safety and content requests only' using errcode = '42501';
  end if;
  return t;
end $$;

create or replace function private.support_post(_ticket uuid, _author uuid, _role text, _kind text, _internal boolean, _body text, _meta jsonb)
returns uuid language sql set search_path = '' as $$
  insert into public.support_messages (ticket_id, author_id, author_role, kind, internal, body, meta)
  values (_ticket, _author, _role, _kind, _internal, _body, coalesce(_meta, '{}'::jsonb)) returning id;
$$;

create or replace function private.support_reopen_until(t public.support_tickets) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case when t.status in ('resolved','closed')
              then coalesce(t.closed_at, t.resolved_at, t.updated_at) + make_interval(days => private.setting_int('support.reopen_days', 14)) end;
$$;

create or replace function private.support_ticket_json(t public.support_tickets, _staff boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
      'id', t.id, 'number', t.number, 'category', t.category, 'subject', t.subject, 'status', t.status,
      'context', t.context, 'business_id', t.business_id, 'created_at', t.created_at, 'updated_at', t.updated_at,
      'last_message_at', t.last_message_at, 'last_staff_reply_at', t.last_staff_reply_at,
      'resolved_at', t.resolved_at, 'closed_at', t.closed_at, 'closed_by', t.closed_by,
      'satisfaction', t.satisfaction, 'satisfaction_comment', t.satisfaction_comment, 'rated_at', t.rated_at,
      'reopen_until', private.support_reopen_until(t))
    || case when _staff then jsonb_build_object(
          'priority', t.priority, 'requester', private.admin_profile_mini(t.requester_id),
          'assignee', case when t.assignee_id is not null then private.admin_profile_mini(t.assignee_id) end,
          'first_response_at', t.first_response_at, 'waiting_since', t.waiting_since, 'reopened_count', t.reopened_count,
          'overdue', t.status = 'open' and t.waiting_since is not null
                     and t.waiting_since < now() - make_interval(hours => private.setting_int('support.first_response_target_hours', 24)))
        else jsonb_build_object(
          'viewer', case when t.requester_id = (select auth.uid()) then 'requester' else 'member' end,
          'answered', t.first_response_at is not null,
          'unread', t.requester_id = (select auth.uid()) and t.last_staff_reply_at is not null and t.last_staff_reply_at > t.requester_seen_at)
        end;
$$;

-- One thread row. Requester view: no staff identity, public event fields only. Staff view: everything.
create or replace function private.support_message_json(m public.support_messages, _staff boolean, _requester uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when _staff then jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'internal', m.internal, 'author_role', m.author_role, 'body', m.body, 'meta', m.meta,
      'created_at', m.created_at, 'author', case when m.author_id is not null then private.admin_profile_mini(m.author_id) end)
    else jsonb_build_object(
      'id', m.id, 'kind', m.kind, 'body', m.body, 'created_at', m.created_at,
      'from', case when m.author_role = 'staff' then 'support' when m.author_role = 'system' then 'system'
                   when m.author_id = (select auth.uid()) then 'you' when m.author_id = _requester then 'requester' else 'member' end,
      'author_name', case when m.author_role in ('requester','member') and m.author_id is distinct from (select auth.uid())
                          then (select p.display_name from public.profiles p where p.id = m.author_id) end,
      'meta', case when m.kind = 'event' then jsonb_strip_nulls(jsonb_build_object('event', m.meta -> 'event', 'from', m.meta -> 'from', 'to', m.meta -> 'to', 'by', m.meta -> 'by'))
                   else '{}'::jsonb end)
    end;
$$;

-- Minimal requester card for staff: identity as shown publicly, account state, age, lineage, counts. No email.
create or replace function private.support_requester_card(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
           'species', p.species, 'aura_color', p.aura_color, 'is_demo', p.is_demo, 'is_test', p.is_test,
           'account_status', private.effective_status(p.account_status, p.suspended_until),
           'suspended_until', case when private.effective_status(p.account_status, p.suspended_until) = 'suspended' then p.suspended_until end,
           'created_at', p.created_at, 'posts_count', p.posts_count, 'followers_count', p.followers_count, 'following_count', p.following_count,
           'email_confirmed', (select u.email_confirmed_at is not null from auth.users u where u.id = p.id),
           'staff_roles', to_jsonb(private.staff_roles(p.id)),
           'tickets_total', (select count(*) from public.support_tickets s where s.requester_id = p.id),
           'tickets_active', (select count(*) from public.support_tickets s where s.requester_id = p.id and s.status in ('open','pending')),
           'reports_filed', (select count(*) from public.reports r where r.reporter_id = p.id),
           'open_reports_against', (select count(*) from public.reports r where r.target_owner_id = p.id and r.status in ('open','reviewing')))
    from public.profiles p where p.id = _id;
$$;

-- Resolves the context ids into what the admin pages need to link to them. Never returns content.
create or replace function private.support_related(_ctx jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare res jsonb := '{}'::jsonb; u uuid; j jsonb; nm text;
begin
  u := private.try_uuid(_ctx ->> 'transmission_id');
  if u is not null then
    select jsonb_build_object('id', t.id, 'exists', true, 'moderation_state', t.moderation_state, 'deleted', t.deleted_at is not null,
                              'author', private.admin_profile_mini(t.author_id), 'created_at', t.created_at)
      into j from public.transmissions t where t.id = u;
    res := res || jsonb_build_object('transmission', coalesce(j, jsonb_build_object('id', u, 'exists', false)));
  end if;
  u := private.try_uuid(_ctx ->> 'report_id'); j := null;
  if u is not null then
    select jsonb_build_object('id', r.id, 'exists', true, 'reason', r.reason, 'status', r.status, 'target_type', r.target_type, 'created_at', r.created_at)
      into j from public.reports r where r.id = u;
    res := res || jsonb_build_object('report', coalesce(j, jsonb_build_object('id', u, 'exists', false)));
  end if;
  u := private.try_uuid(_ctx ->> 'campaign_id'); j := null;
  if u is not null then
    if to_regclass('public.ad_campaigns') is not null then
      begin
        execute 'select jsonb_build_object(''id'', c.id, ''exists'', true, ''name'', to_jsonb(c) ->> ''name'', ''status'', to_jsonb(c) ->> ''status'') from public.ad_campaigns c where c.id = $1'
          into j using u;
      exception when others then j := null;
      end;
    end if;
    res := res || jsonb_build_object('campaign', coalesce(j, jsonb_build_object('id', u, 'exists', false)));
  end if;
  u := private.try_uuid(_ctx ->> 'business_id');
  if u is not null then
    nm := null;
    if to_regclass('public.businesses') is not null then
      begin
        execute 'select to_jsonb(b) ->> ''name'' from public.businesses b where b.id = $1' into nm using u;
      exception when others then nm := null;
      end;
    end if;
    res := res || jsonb_build_object('business', jsonb_strip_nulls(jsonb_build_object('id', u, 'name', nm)));
  end if;
  if _ctx ? 'page' then res := res || jsonb_build_object('page', _ctx ->> 'page'); end if;
  return res;
end $$;

-- Validates the requester-supplied context and returns the normalised object.
create or replace function private.support_context(_ctx jsonb, _uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare res jsonb := '{}'::jsonb; k text; val text; u uuid; biz uuid; c jsonb;
begin
  if _ctx is null or jsonb_typeof(_ctx) = 'null' then return res; end if;
  if jsonb_typeof(_ctx) <> 'object' then raise exception 'context must be an object' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(_ctx) loop
    if k not in ('business_id','campaign_id','transmission_id','report_id','page') then
      raise exception 'unknown context field' using errcode = '22023';
    end if;
    if jsonb_typeof(_ctx -> k) = 'null' then continue; end if;
    if jsonb_typeof(_ctx -> k) <> 'string' then raise exception 'context values must be text' using errcode = '22023'; end if;
  end loop;

  val := nullif(btrim(_ctx ->> 'page'), '');
  if val is not null then
    if char_length(val) > 200 or val !~ '^/[A-Za-z0-9/_.~%@?&=+:,#-]*$' or val like '//%' then
      raise exception 'page must be a path on this site' using errcode = '22023';
    end if;
    res := res || jsonb_build_object('page', val);
  end if;

  if nullif(_ctx ->> 'business_id', '') is not null then
    biz := private.try_uuid(_ctx ->> 'business_id');
    -- Same answer whether the business does not exist or the caller is not in it.
    if biz is null or not private.support_is_member(biz) then
      raise exception 'you are not a member of this business' using errcode = '42501';
    end if;
    res := res || jsonb_build_object('business_id', biz);
  end if;

  if nullif(_ctx ->> 'transmission_id', '') is not null then
    u := private.try_uuid(_ctx ->> 'transmission_id');
    if u is null or not private.can_view_transmission(u, _uid) then
      raise exception 'the related transmission was not found' using errcode = '22023';
    end if;
    res := res || jsonb_build_object('transmission_id', u);
  end if;

  if nullif(_ctx ->> 'report_id', '') is not null then
    u := private.try_uuid(_ctx ->> 'report_id');
    if u is null or not exists (select 1 from public.reports r where r.id = u and r.reporter_id = _uid) then
      raise exception 'the related report was not found' using errcode = '22023';
    end if;
    res := res || jsonb_build_object('report_id', u);
  end if;

  if nullif(_ctx ->> 'campaign_id', '') is not null then
    u := private.try_uuid(_ctx ->> 'campaign_id'); c := null;
    if u is not null and to_regclass('public.ad_campaigns') is not null then
      begin
        execute 'select to_jsonb(c) from public.ad_campaigns c where c.id = $1' into c using u;
      exception when others then c := null;
      end;
    end if;
    -- The campaign must be the caller's own, or belong to the business named in the same context.
    if c is null or not (
         c ->> 'owner_id' = _uid::text
         or (biz is not null and (c ->> 'business_id') = biz::text)) then
      raise exception 'the related campaign was not found' using errcode = '22023';
    end if;
    res := res || jsonb_build_object('campaign_id', u);
  end if;
  return res;
end $$;

-- In-app notification to the requester. One row per event so a second reply is never swallowed.
create or replace function private.support_notify_requester(t public.support_tickets, _event text, _text text, _key text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(t.requester_id, null, 'system', 'support_ticket', t.id,
           jsonb_build_object('event', _event, 'ticket_id', t.id, 'ticket_number', t.number, 'text', _text),
           'support:' || t.id::text || ':' || _key);
$$;

-- In-app notification to a staff member (assignment, requester activity on their ticket).
create or replace function private.support_notify_staff(_staff uuid, t public.support_tickets, _event text, _text text) returns void
language sql security definer set search_path = '' as $$
  select private.notify(_staff, null, 'system', 'support_ticket', t.id,
           jsonb_build_object('event', _event, 'staff_ticket_id', t.id, 'ticket_number', t.number, 'text', _text),
           'support-staff:' || t.id::text || ':' || _event)
   where _staff is not null and _staff is distinct from (select auth.uid())
     and private.has_role(_staff, array['super_admin','admin','support','moderator']);
$$;

-- The caller's own tickets and the public part of their threads, for the personal data export.
create or replace function private.support_export(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'number', t.number, 'category', t.category, 'subject', t.subject, 'status', t.status, 'context', t.context,
           'created_at', t.created_at, 'resolved_at', t.resolved_at, 'closed_at', t.closed_at,
           'satisfaction', t.satisfaction, 'satisfaction_comment', t.satisfaction_comment,
           'messages', (select coalesce(jsonb_agg(jsonb_build_object(
                           'from', case when m.author_role = 'staff' then 'support' when m.author_id = _uid then 'you' else m.author_role end,
                           'kind', m.kind, 'body', m.body, 'created_at', m.created_at) order by m.created_at, m.id), '[]'::jsonb)
                          from public.support_messages m where m.ticket_id = t.id and not m.internal and m.kind = 'message'))
         order by t.created_at), '[]'::jsonb)
    from public.support_tickets t where t.requester_id = _uid;
$$;

-- Rate limits (attempt log needs trigger depth > 0, see private.recent_count).
create or replace function private.support_tickets_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    perform private.rate_limit('support requests', private.recent_count('support_tickets', new.requester_id, interval '1 day'),
                               private.setting_int('limits.support_tickets_per_day', 5));
  end if;
  return new;
end $$;
drop trigger if exists support_tickets_before_insert on public.support_tickets;
create trigger support_tickets_before_insert before insert on public.support_tickets
  for each row execute function private.support_tickets_before_insert();

create or replace function private.support_messages_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null and new.kind = 'message' and new.author_role in ('requester','member') then
    perform private.rate_limit('support replies', private.recent_count('support_messages', new.author_id, interval '1 hour'),
                               private.setting_int('limits.support_messages_per_hour', 30));
  end if;
  return new;
end $$;
drop trigger if exists support_messages_before_insert on public.support_messages;
create trigger support_messages_before_insert before insert on public.support_messages
  for each row execute function private.support_messages_before_insert();

revoke all on function
  private.support_clean(text, boolean), private.support_is_member(uuid), private.support_access(public.support_tickets),
  private.support_scope(uuid), private.support_staff_ticket(uuid), private.support_post(uuid, uuid, text, text, boolean, text, jsonb),
  private.support_reopen_until(public.support_tickets), private.support_ticket_json(public.support_tickets, boolean),
  private.support_message_json(public.support_messages, boolean, uuid), private.support_requester_card(uuid),
  private.support_related(jsonb), private.support_context(jsonb, uuid),
  private.support_notify_requester(public.support_tickets, text, text, text),
  private.support_notify_staff(uuid, public.support_tickets, text, text), private.support_export(uuid),
  private.support_tickets_before_insert(), private.support_messages_before_insert()
  from public, anon, authenticated;

-- ───────────────────────── requester API ─────────────────────────
create or replace function public.support_create_ticket(_category text, _subject text, _body text, _context jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid()); cat text := lower(btrim(coalesce(_category, '')));
  s text := private.support_clean(_subject, false); b text := private.support_clean(_body, true);
  ctx jsonb; t public.support_tickets;
begin
  if v is null then raise exception 'sign in to contact support' using errcode = '28000'; end if;
  if not exists (select 1 from public.profiles p where p.id = v and not p.is_demo) or not private.not_deleting(v) then
    raise exception 'this account cannot open support requests' using errcode = '42501';
  end if;
  if cat not in ('account','safety','content','billing_ads','bug','other') then raise exception 'choose a topic' using errcode = '22023'; end if;
  if char_length(s) < 3 then raise exception 'add a subject (at least 3 characters)' using errcode = '22023'; end if;
  if char_length(s) > 140 then raise exception 'subjects are limited to 140 characters' using errcode = '22001'; end if;
  if char_length(b) < 10 then raise exception 'describe what happened (at least 10 characters)' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'messages are limited to 5000 characters' using errcode = '22001'; end if;
  ctx := private.support_context(_context, v);
  insert into public.support_tickets (requester_id, business_id, category, subject, priority, context)
  values (v, private.try_uuid(ctx ->> 'business_id'), cat, s, case when cat = 'safety' then 2 else 3 end, ctx)
  returning * into t;
  perform private.support_post(t.id, v, 'requester', 'message', false, b, null);
  return private.support_ticket_json(t, false);
end $$;

create or replace function public.support_my_tickets(_filter text default 'all', _business uuid default null, _before timestamptz default null,
                                                     _before_id uuid default null, _limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid()); f text := coalesce(_filter, 'all');
  lim integer := least(greatest(coalesce(_limit, 20), 1), 50); items jsonb; n integer; last_at timestamptz; last_id uuid;
begin
  if v is null then raise exception 'sign in to see your support requests' using errcode = '28000'; end if;
  if f not in ('all','active','done') then raise exception 'unknown filter' using errcode = '22023'; end if;
  if _business is not null and not private.support_is_member(_business) then
    raise exception 'you are not a member of this business' using errcode = '42501';
  end if;
  with page as (
    select t from public.support_tickets t
     where case when _business is null then t.requester_id = v else t.business_id = _business end
       and (f = 'all' or (f = 'active' and t.status in ('open','pending')) or (f = 'done' and t.status in ('resolved','closed')))
       and (_before is null or (t.last_message_at, t.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
     order by t.last_message_at desc, t.id desc limit lim
  )
  select jsonb_agg(private.support_ticket_json(p.t, false) || jsonb_build_object('preview', (
             select jsonb_build_object('from', case when m.author_role = 'staff' then 'support' when m.author_id = v then 'you' else 'member' end,
                                       'text', left(regexp_replace(m.body, '\s+', ' ', 'g'), 160))
               from public.support_messages m
              where m.ticket_id = (p.t).id and not m.internal and m.kind = 'message'
              order by m.created_at desc, m.id desc limit 1))
           order by (p.t).last_message_at desc, (p.t).id desc),
         count(*), min((p.t).last_message_at)
    into items, n, last_at from page p;
  if n = lim then
    select (x ->> 'id')::uuid into last_id from jsonb_array_elements(items) with ordinality e(x, o) order by o desc limit 1;
  end if;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('before', last_at, 'before_id', last_id) end);
end $$;

create or replace function public.support_get_ticket(_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.support_tickets; acc text; tj jsonb; until timestamptz;
begin
  if v is null then raise exception 'sign in to see your support requests' using errcode = '28000'; end if;
  select * into t from public.support_tickets where id = _id;
  acc := case when t.id is not null then private.support_access(t) end;
  if acc is null then raise exception 'support request not found' using errcode = 'P0002'; end if;   -- same answer for "not yours"
  tj := private.support_ticket_json(t, false);
  until := private.support_reopen_until(t);
  if acc = 'requester' and t.last_staff_reply_at is not null and t.requester_seen_at < t.last_staff_reply_at then
    update public.support_tickets set requester_seen_at = now() where id = t.id;
  end if;
  return jsonb_build_object(
    'ticket', tj,
    'messages', (select coalesce(jsonb_agg(private.support_message_json(m, false, t.requester_id) order by m.created_at, m.id), '[]'::jsonb)
                   from public.support_messages m where m.ticket_id = t.id and not m.internal),
    'can', jsonb_build_object(
      'reply', t.status in ('open','pending'),
      'close', acc = 'requester' and t.status in ('open','pending','resolved'),
      'reopen', acc = 'requester' and t.status in ('resolved','closed') and until > now(),
      'rate', acc = 'requester' and t.status in ('resolved','closed') and t.first_response_at is not null));
end $$;

create or replace function public.support_reply(_id uuid, _body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.support_tickets; acc text; b text := private.support_clean(_body, true); mid uuid;
begin
  if v is null then raise exception 'sign in to reply' using errcode = '28000'; end if;
  select * into t from public.support_tickets where id = _id for update;
  acc := case when t.id is not null then private.support_access(t) end;
  if acc is null then raise exception 'support request not found' using errcode = 'P0002'; end if;
  if t.status not in ('open','pending') then raise exception 'this request is closed — reopen it to add a message' using errcode = '22023'; end if;
  if char_length(b) < 1 then raise exception 'write a message first' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'messages are limited to 5000 characters' using errcode = '22001'; end if;
  mid := private.support_post(t.id, v, acc, 'message', false, b, null);
  update public.support_tickets
     set status = 'open', waiting_since = coalesce(waiting_since, now()), last_message_at = now(), updated_at = now(),
         requester_seen_at = case when acc = 'requester' then now() else requester_seen_at end
   where id = t.id returning * into t;
  perform private.support_notify_staff(t.assignee_id, t, 'support_requester_reply', format('New reply on support request #%s', t.number));
  return jsonb_build_object('ok', true, 'message_id', mid, 'status', t.status);
end $$;

create or replace function public.support_close_ticket(_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.support_tickets;
begin
  if v is null then raise exception 'sign in to continue' using errcode = '28000'; end if;
  select * into t from public.support_tickets where id = _id for update;
  if t.id is null or t.requester_id <> v then
    if t.id is not null and private.support_access(t) = 'member' then
      raise exception 'only the being who opened this request can close it' using errcode = '42501';
    end if;
    raise exception 'support request not found' using errcode = 'P0002';
  end if;
  if t.status = 'closed' then raise exception 'this request is already closed' using errcode = '22023'; end if;
  perform private.support_post(t.id, v, 'requester', 'event', false, null,
            jsonb_build_object('event', 'status', 'from', t.status, 'to', 'closed', 'by', 'requester'));
  update public.support_tickets
     set status = 'closed', closed_at = now(), closed_by = 'requester', waiting_since = null, updated_at = now(), requester_seen_at = now()
   where id = t.id returning * into t;
  return jsonb_build_object('ok', true, 'status', t.status);
end $$;

create or replace function public.support_reopen_ticket(_id uuid, _body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.support_tickets; b text := private.support_clean(_body, true); mid uuid;
begin
  if v is null then raise exception 'sign in to continue' using errcode = '28000'; end if;
  select * into t from public.support_tickets where id = _id for update;
  if t.id is null or t.requester_id <> v then
    if t.id is not null and private.support_access(t) = 'member' then
      raise exception 'only the being who opened this request can reopen it' using errcode = '42501';
    end if;
    raise exception 'support request not found' using errcode = 'P0002';
  end if;
  if t.status not in ('resolved','closed') then raise exception 'this request is still open' using errcode = '22023'; end if;
  if private.support_reopen_until(t) <= now() then
    raise exception 'this request can no longer be reopened — please open a new one' using errcode = '22023';
  end if;
  if char_length(b) < 3 then raise exception 'tell us what still needs attention (at least 3 characters)' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'messages are limited to 5000 characters' using errcode = '22001'; end if;
  perform private.support_post(t.id, v, 'requester', 'event', false, null,
            jsonb_build_object('event', 'status', 'from', t.status, 'to', 'open', 'by', 'requester'));
  if t.satisfaction is not null then
    perform private.support_post(t.id, null, 'system', 'event', true, null,
              jsonb_build_object('event', 'rating_cleared', 'rating', t.satisfaction));
  end if;
  mid := private.support_post(t.id, v, 'requester', 'message', false, b, null);
  update public.support_tickets
     set status = 'open', waiting_since = now(), resolved_at = null, closed_at = null, closed_by = null,
         reopened_count = reopened_count + 1, satisfaction = null, satisfaction_comment = null, rated_at = null,
         last_message_at = now(), updated_at = now(), requester_seen_at = now()
   where id = t.id returning * into t;
  perform private.support_notify_staff(t.assignee_id, t, 'support_reopened', format('Support request #%s was reopened', t.number));
  return jsonb_build_object('ok', true, 'message_id', mid, 'status', t.status);
end $$;

create or replace function public.support_rate_ticket(_id uuid, _rating integer, _comment text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.support_tickets; c text := nullif(private.support_clean(_comment, true), '');
begin
  if v is null then raise exception 'sign in to continue' using errcode = '28000'; end if;
  select * into t from public.support_tickets where id = _id for update;
  if t.id is null or t.requester_id <> v then
    if t.id is not null and private.support_access(t) = 'member' then
      raise exception 'only the being who opened this request can rate it' using errcode = '42501';
    end if;
    raise exception 'support request not found' using errcode = 'P0002';
  end if;
  if t.status not in ('resolved','closed') or t.first_response_at is null then
    raise exception 'you can rate a request once support has answered and it is resolved or closed' using errcode = '22023';
  end if;
  if _rating is null or _rating not between 1 and 5 then raise exception 'choose a rating from 1 to 5' using errcode = '22023'; end if;
  if c is not null and char_length(c) > 500 then raise exception 'comments are limited to 500 characters' using errcode = '22001'; end if;
  update public.support_tickets set satisfaction = _rating, satisfaction_comment = c, rated_at = now(), updated_at = now(), requester_seen_at = now()
   where id = t.id;
  perform private.support_post(t.id, null, 'system', 'event', true, null,
            jsonb_build_object('event', 'rated', 'rating', _rating, 'previous', t.satisfaction));
  return jsonb_build_object('ok', true, 'satisfaction', _rating);
end $$;

revoke execute on function
  public.support_create_ticket(text, text, text, jsonb), public.support_my_tickets(text, uuid, timestamptz, uuid, integer),
  public.support_get_ticket(uuid), public.support_reply(uuid, text), public.support_close_ticket(uuid),
  public.support_reopen_ticket(uuid, text), public.support_rate_ticket(uuid, integer, text)
  from public, anon;
grant execute on function
  public.support_create_ticket(text, text, text, jsonb), public.support_my_tickets(text, uuid, timestamptz, uuid, integer),
  public.support_get_ticket(uuid), public.support_reply(uuid, text), public.support_close_ticket(uuid),
  public.support_reopen_ticket(uuid, text), public.support_rate_ticket(uuid, integer, text)
  to authenticated;

-- ───────────────────────── staff API ─────────────────────────
create or replace function public.admin_support_list(_status text default 'active', _category text default null, _assignee text default null,
                                                     _priority integer default null, _q text default null, _overdue boolean default false,
                                                     _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' set plan_cache_mode = 'force_custom_plan' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  scope text[] := private.support_scope(v);
  st text := coalesce(nullif(_status, ''), 'active'); cat text := nullif(_category, ''); asg text := nullif(_assignee, '');
  q text := nullif(btrim(coalesce(_q, '')), ''); qn bigint; qh text; pat text; asg_id uuid;
  lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
  target interval := make_interval(hours => private.setting_int('support.first_response_target_hours', 24));
  queue boolean; items jsonb; n integer; counts jsonb;
begin
  if st not in ('active','open','pending','resolved','closed','all') then raise exception 'unknown status' using errcode = '22023'; end if;
  if cat is not null and cat not in ('account','safety','content','billing_ads','bug','other') then raise exception 'unknown category' using errcode = '22023'; end if;
  if _priority is not null and _priority not between 1 and 4 then raise exception 'priority is 1–4' using errcode = '22023'; end if;
  if asg is not null and asg not in ('me','unassigned','any') then
    asg_id := private.try_uuid(asg);
    if asg_id is null then raise exception 'unknown assignment filter' using errcode = '22023'; end if;
  end if;
  if q is not null then
    if char_length(q) > 100 then raise exception 'search is limited to 100 characters' using errcode = '22001'; end if;
    if q ~ '^#?[0-9]{1,15}$' then qn := ltrim(q, '#')::bigint;
    elsif q ~ '^@[A-Za-z0-9_.]{1,30}$' then qh := lower(substr(q, 2));
    else pat := '%' || private.like_escape(q) || '%'; end if;
  end if;
  queue := st in ('active','open','pending');
  with page as (
    select t from public.support_tickets t
     where (scope is null or t.category = any(scope))
       and (st = 'all' or (st = 'active' and t.status in ('open','pending')) or t.status = st)
       and (cat is null or t.category = cat)
       and (_priority is null or t.priority = _priority)
       and (asg is null or asg = 'any' or (asg = 'me' and t.assignee_id = v) or (asg = 'unassigned' and t.assignee_id is null)
            or (asg_id is not null and t.assignee_id = asg_id))
       and (not coalesce(_overdue, false) or (t.status = 'open' and t.waiting_since < now() - target))
       and (qn is null or t.number = qn)
       and (qh is null or t.requester_id in (select p.id from public.profiles p where lower(p.handle) = qh))
       and (pat is null or t.subject ilike pat)
     order by case when queue then t.priority end asc nulls last,
              case when queue then t.waiting_since end asc nulls last,
              t.last_message_at desc, t.id
     offset off limit lim
  )
  select jsonb_agg(private.support_ticket_json(p.t, true) || jsonb_build_object('preview', (
             select jsonb_build_object('from', m.author_role, 'text', left(regexp_replace(m.body, '\s+', ' ', 'g'), 160))
               from public.support_messages m
              where m.ticket_id = (p.t).id and not m.internal and m.kind = 'message'
              order by m.created_at desc, m.id desc limit 1))),
         count(*)
    into items, n from page p;
  -- Counters cover the active queue only (partial index), never the whole history.
  select jsonb_build_object(
      'active', count(*), 'open', count(*) filter (where t.status = 'open'), 'pending', count(*) filter (where t.status = 'pending'),
      'unassigned', count(*) filter (where t.assignee_id is null), 'mine', count(*) filter (where t.assignee_id = v),
      'overdue', count(*) filter (where t.status = 'open' and t.waiting_since < now() - target))
    into counts from public.support_tickets t
   where t.status in ('open','pending') and (scope is null or t.category = any(scope));
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts,
    'scope', to_jsonb(scope), 'target_hours', private.setting_int('support.first_response_target_hours', 24),
    'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;
comment on function public.admin_support_list(text, text, text, integer, text, boolean, integer, integer) is 'admin-console: support queue (super_admin, admin, support; moderator: safety + content)';

create or replace function public.admin_support_get(_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  scope text[] := private.support_scope(v); t public.support_tickets;
begin
  select * into t from public.support_tickets where id = _id;
  if t.id is null then raise exception 'support request not found' using errcode = 'P0002'; end if;
  if scope is not null and not (t.category = any(scope)) then
    raise exception 'permission denied: moderators handle safety and content requests only' using errcode = '42501';
  end if;
  -- Reading a ticket is a sensitive read: audited once per agent and ticket per 30 minutes.
  if not exists (select 1 from public.admin_audit_log a
                  where a.actor_id = v and a.created_at > now() - interval '30 minutes'
                    and a.action = 'support_ticket_view' and a.target_id = t.id::text) then
    perform private.admin_audit('support_ticket_view', 'support_ticket', t.id::text,
              jsonb_build_object('number', t.number, 'requester', private.handle_of(t.requester_id), 'category', t.category));
  end if;
  return jsonb_build_object(
    'ticket', private.support_ticket_json(t, true),
    'messages', (select coalesce(jsonb_agg(private.support_message_json(m, true, t.requester_id) order by m.created_at, m.id), '[]'::jsonb)
                   from public.support_messages m where m.ticket_id = t.id),
    'requester', private.support_requester_card(t.requester_id),
    'related', private.support_related(t.context),
    'other_tickets', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'subject', o.subject, 'status', o.status,
                                 'category', o.category, 'created_at', o.created_at) order by o.created_at desc)
                                from (select * from public.support_tickets x
                                       where x.requester_id = t.requester_id and x.id <> t.id and (scope is null or x.category = any(scope))
                                       order by x.created_at desc limit 10) o), '[]'::jsonb),
    'reopen_days', private.setting_int('support.reopen_days', 14));
end $$;
comment on function public.admin_support_get(uuid) is 'admin-console: support ticket with thread, internal notes and minimal requester card; view is audited';

create or replace function public.admin_support_staff()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
begin
  return coalesce((select jsonb_agg(private.admin_profile_mini(s.id) || jsonb_build_object('roles', to_jsonb(private.staff_roles(s.id)),
                                      'all_categories', private.support_scope(s.id) is null) order by s.handle)
                     from (select p.id, p.handle from public.profiles p
                            where p.id in (select r.user_id from public.user_roles r where r.role::text in ('super_admin','admin','support','moderator')
                                           union select a.id from public.profiles a where a.is_admin)) s), '[]'::jsonb);
end $$;
comment on function public.admin_support_staff() is 'admin-console: staff members a support ticket can be assigned to';

create or replace function public.admin_support_assign(_id uuid, _assignee uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  t public.support_tickets := private.support_staff_ticket(_id); ascope text[];
begin
  if _assignee is not distinct from t.assignee_id then
    return jsonb_build_object('ok', true, 'changed', false, 'assignee', case when t.assignee_id is not null then private.admin_profile_mini(t.assignee_id) end);
  end if;
  if _assignee is not null then
    ascope := private.support_scope(_assignee);
    if ascope is not null and not (t.category = any(ascope)) then
      raise exception 'support requests can only be assigned to staff who handle this topic' using errcode = '22023';
    end if;
  end if;
  perform private.support_post(t.id, v, 'staff', 'event', true, null,
            jsonb_build_object('event', 'assigned', 'from', private.handle_of(t.assignee_id), 'to', private.handle_of(_assignee)));
  update public.support_tickets set assignee_id = _assignee, updated_at = now() where id = t.id returning * into t;
  perform private.admin_audit('support_assign', 'support_ticket', t.id::text,
            jsonb_build_object('number', t.number, 'assignee', private.handle_of(_assignee)));
  perform private.support_notify_staff(_assignee, t, 'support_assigned', format('Support request #%s was assigned to you', t.number));
  return jsonb_build_object('ok', true, 'changed', true, 'assignee', case when _assignee is not null then private.admin_profile_mini(_assignee) end);
end $$;
comment on function public.admin_support_assign(uuid, uuid) is 'admin-console: assign a support ticket (null assignee = unassign)';

create or replace function public.admin_support_reply(_id uuid, _body text, _status text default 'pending')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  t public.support_tickets := private.support_staff_ticket(_id);
  b text := private.support_clean(_body, true); st text := coalesce(nullif(_status, ''), 'pending'); mid uuid; prev text;
begin
  if st not in ('pending','open','resolved') then raise exception 'after a reply the request is pending, open or resolved' using errcode = '22023'; end if;
  if t.status = 'closed' then raise exception 'this request is closed — reopen it before replying' using errcode = '22023'; end if;
  if char_length(b) < 1 then raise exception 'write a reply first' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'replies are limited to 5000 characters' using errcode = '22001'; end if;
  prev := t.status;
  mid := private.support_post(t.id, v, 'staff', 'message', false, b, null);
  if t.assignee_id is null then
    perform private.support_post(t.id, v, 'staff', 'event', true, null,
              jsonb_build_object('event', 'assigned', 'from', null, 'to', private.handle_of(v), 'auto', true));
  end if;
  if st is distinct from prev then
    perform private.support_post(t.id, v, 'staff', 'event', st <> 'resolved' and prev <> 'resolved', null,
              jsonb_build_object('event', 'status', 'from', prev, 'to', st, 'by', 'support'));
  end if;
  update public.support_tickets
     set status = st, assignee_id = coalesce(assignee_id, v),
         first_response_at = coalesce(first_response_at, now()), last_staff_reply_at = now(), last_message_at = now(), updated_at = now(),
         waiting_since = case when st = 'open' then now() else null end,
         resolved_at = case when st = 'resolved' then now() else null end
   where id = t.id returning * into t;
  perform private.admin_audit('support_reply', 'support_ticket', t.id::text,
            jsonb_build_object('number', t.number, 'message_id', mid, 'length', char_length(b), 'status', st, 'previous_status', prev));
  perform private.support_notify_requester(t, 'support_reply',
            case when st = 'resolved' then format('Support answered your request “%s” and marked it resolved', t.subject)
                 else format('Support replied to your request “%s”', t.subject) end, mid::text);
  return jsonb_build_object('ok', true, 'message_id', mid, 'status', t.status);
end $$;
comment on function public.admin_support_reply(uuid, text, text) is 'admin-console: reply to the requester on a support ticket (notifies them, audited)';

create or replace function public.admin_support_note(_id uuid, _body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  t public.support_tickets := private.support_staff_ticket(_id); b text := private.support_clean(_body, true); mid uuid;
begin
  if char_length(b) < 1 then raise exception 'write a note first' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'notes are limited to 5000 characters' using errcode = '22001'; end if;
  mid := private.support_post(t.id, v, 'staff', 'note', true, b, null);
  update public.support_tickets set updated_at = now() where id = t.id;
  perform private.admin_audit('support_note', 'support_ticket', t.id::text, jsonb_build_object('number', t.number, 'message_id', mid, 'length', char_length(b)));
  return jsonb_build_object('ok', true, 'message_id', mid);
end $$;
comment on function public.admin_support_note(uuid, text) is 'admin-console: staff-only internal note on a support ticket (never visible to the requester)';

create or replace function public.admin_support_update(_id uuid, _status text default null, _priority integer default null, _category text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
  t public.support_tickets := private.support_staff_ticket(_id);
  st text := nullif(_status, ''); cat text := nullif(_category, ''); changes jsonb := '{}'::jsonb; prev text := t.status;
begin
  if st is null and _priority is null and cat is null then raise exception 'nothing to change' using errcode = '22023'; end if;
  if st is not null and st not in ('open','pending','resolved','closed') then raise exception 'unknown status' using errcode = '22023'; end if;
  if _priority is not null and _priority not between 1 and 4 then raise exception 'priority is 1–4' using errcode = '22023'; end if;
  if cat is not null and cat not in ('account','safety','content','billing_ads','bug','other') then raise exception 'unknown category' using errcode = '22023'; end if;

  if _priority is not null and _priority <> t.priority then
    perform private.support_post(t.id, v, 'staff', 'event', true, null, jsonb_build_object('event', 'priority', 'from', t.priority, 'to', _priority));
    changes := changes || jsonb_build_object('priority', jsonb_build_array(t.priority, _priority));
    update public.support_tickets set priority = _priority where id = t.id;
  end if;
  if cat is not null and cat <> t.category then
    perform private.support_post(t.id, v, 'staff', 'event', true, null, jsonb_build_object('event', 'category', 'from', t.category, 'to', cat));
    changes := changes || jsonb_build_object('category', jsonb_build_array(t.category, cat));
    update public.support_tickets set category = cat where id = t.id;
  end if;
  if st is not null and st <> prev then
    -- open ⇄ pending is desk housekeeping: kept on the staff timeline only.
    perform private.support_post(t.id, v, 'staff', 'event', prev in ('open','pending') and st in ('open','pending'), null,
              jsonb_build_object('event', 'status', 'from', prev, 'to', st, 'by', 'support'));
    changes := changes || jsonb_build_object('status', jsonb_build_array(prev, st));
    update public.support_tickets
       set status = st,
           waiting_since = case when st = 'open' then coalesce(waiting_since, now()) else null end,
           resolved_at = case when st in ('resolved','closed') then coalesce(resolved_at, now()) else null end,
           closed_at = case when st = 'closed' then now() else null end,
           closed_by = case when st = 'closed' then 'staff' else null end,
           reopened_count = reopened_count + case when prev in ('resolved','closed') and st in ('open','pending') then 1 else 0 end
     where id = t.id;
  end if;
  if changes = '{}'::jsonb then return jsonb_build_object('ok', true, 'changed', false); end if;
  update public.support_tickets set updated_at = now() where id = t.id returning * into t;
  perform private.admin_audit('support_update', 'support_ticket', t.id::text, jsonb_build_object('number', t.number, 'changes', changes));
  if changes ? 'status' and (st in ('resolved','closed') or prev in ('resolved','closed')) then
    perform private.support_notify_requester(t, 'support_status',
              case st when 'resolved' then format('Support marked your request “%s” as resolved', t.subject)
                      when 'closed' then format('Support closed your request “%s”', t.subject)
                      else format('Support reopened your request “%s”', t.subject) end,
              'status:' || st || ':' || extract(epoch from now())::bigint::text);
  end if;
  return jsonb_build_object('ok', true, 'changed', true, 'ticket', private.support_ticket_json(t, true));
end $$;
comment on function public.admin_support_update(uuid, text, integer, text) is 'admin-console: change status, priority or category of a support ticket (audited; status changes notify the requester)';

create or replace function public.admin_support_stats(_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support','moderator','analyst']);
  d integer := least(greatest(coalesce(_days, 30), 1), 365); since timestamptz;
  target_h integer := private.setting_int('support.first_response_target_hours', 24);
  backlog jsonb; fr jsonb; res jsonb; sat jsonb; vol jsonb;
begin
  since := now() - make_interval(days => d);
  select jsonb_build_object(
      'open', count(*) filter (where t.status = 'open'), 'pending', count(*) filter (where t.status = 'pending'),
      'unassigned', count(*) filter (where t.assignee_id is null),
      'overdue', count(*) filter (where t.status = 'open' and t.waiting_since < now() - make_interval(hours => target_h)),
      'oldest_waiting_since', min(t.waiting_since) filter (where t.status = 'open'),
      'by_category', (select coalesce(jsonb_object_agg(c.category, c.n), '{}'::jsonb) from (
                        select x.category, count(*) as n from public.support_tickets x where x.status in ('open','pending') group by 1) c),
      'by_priority', (select coalesce(jsonb_object_agg(c.priority, c.n), '{}'::jsonb) from (
                        select x.priority, count(*) as n from public.support_tickets x where x.status in ('open','pending') group by 1) c))
    into backlog from public.support_tickets t where t.status in ('open','pending');
  select jsonb_build_object(
      'n', count(*),
      'median_minutes', round((percentile_cont(0.5) within group (order by extract(epoch from t.first_response_at - t.created_at)) / 60)::numeric, 1),
      'p90_minutes', round((percentile_cont(0.9) within group (order by extract(epoch from t.first_response_at - t.created_at)) / 60)::numeric, 1),
      'within_target', count(*) filter (where t.first_response_at - t.created_at <= make_interval(hours => target_h)))
    into fr from public.support_tickets t where t.created_at >= since and t.first_response_at is not null;
  select jsonb_build_object(
      'n', count(*),
      'median_hours', round((percentile_cont(0.5) within group (order by extract(epoch from t.resolved_at - t.created_at)) / 3600)::numeric, 1),
      'p90_hours', round((percentile_cont(0.9) within group (order by extract(epoch from t.resolved_at - t.created_at)) / 3600)::numeric, 1))
    into res from public.support_tickets t where t.resolved_at >= since;
  select jsonb_build_object(
      'n', count(*), 'average', round(avg(t.satisfaction)::numeric, 2),
      'distribution', jsonb_build_object('1', count(*) filter (where t.satisfaction = 1), '2', count(*) filter (where t.satisfaction = 2),
                                         '3', count(*) filter (where t.satisfaction = 3), '4', count(*) filter (where t.satisfaction = 4),
                                         '5', count(*) filter (where t.satisfaction = 5)))
    into sat from public.support_tickets t where t.rated_at >= since and t.satisfaction is not null;
  select jsonb_build_object('created', count(*), 'awaiting_first_response', count(*) filter (where t.first_response_at is null and t.status = 'open'))
    into vol from public.support_tickets t where t.created_at >= since;
  return jsonb_build_object(
    'generated_at', now(), 'window_days', d, 'first_response_target_hours', target_h,
    'open', backlog -> 'open', 'pending', backlog -> 'pending', 'unassigned', backlog -> 'unassigned', 'overdue', backlog -> 'overdue',
    'oldest_waiting_since', backlog -> 'oldest_waiting_since',
    'backlog_by_category', backlog -> 'by_category', 'backlog_by_priority', backlog -> 'by_priority',
    'created_in_window', vol -> 'created', 'awaiting_first_response', vol -> 'awaiting_first_response',
    'resolved_in_window', res -> 'n',
    'first_response', fr, 'resolution', res, 'satisfaction', sat);
end $$;
comment on function public.admin_support_stats(integer) is 'admin-console: aggregate support metrics (all staff roles incl. analyst; no personal data)';

create or replace function public.admin_support_macros()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','support','moderator']);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'body', m.body, 'category', m.category,
                             'updated_at', m.updated_at, 'updated_by', private.handle_of(coalesce(m.updated_by, m.created_by))) order by lower(m.title))
                     from public.support_macros m), '[]'::jsonb);
end $$;
comment on function public.admin_support_macros() is 'admin-console: canned replies for the support desk';

create or replace function public.admin_support_save_macro(_id uuid, _title text, _body text, _category text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','support']);
  ti text := private.support_clean(_title, false); b text := private.support_clean(_body, true); cat text := nullif(_category, ''); mid uuid;
begin
  if char_length(ti) < 2 then raise exception 'add a title (at least 2 characters)' using errcode = '22023'; end if;
  if char_length(ti) > 80 then raise exception 'titles are limited to 80 characters' using errcode = '22001'; end if;
  if char_length(b) < 1 then raise exception 'write the reply text first' using errcode = '22023'; end if;
  if char_length(b) > 5000 then raise exception 'replies are limited to 5000 characters' using errcode = '22001'; end if;
  if cat is not null and cat not in ('account','safety','content','billing_ads','bug','other') then raise exception 'unknown category' using errcode = '22023'; end if;
  if _id is null then
    if (select count(*) from public.support_macros) >= 200 then raise exception 'there are already 200 canned replies — remove one first' using errcode = '22023'; end if;
    insert into public.support_macros (title, body, category, created_by, updated_by) values (ti, b, cat, v, v) returning id into mid;
  else
    update public.support_macros set title = ti, body = b, category = cat, updated_by = v, updated_at = now() where id = _id returning id into mid;
    if mid is null then raise exception 'canned reply not found' using errcode = 'P0002'; end if;
  end if;
  perform private.admin_audit('support_macro_save', 'support_macro', mid::text, jsonb_build_object('title', ti, 'created', _id is null));
  return jsonb_build_object('ok', true, 'id', mid);
end $$;
comment on function public.admin_support_save_macro(uuid, text, text, text) is 'admin-console: create or edit a canned reply (super_admin, admin, support)';

create or replace function public.admin_support_delete_macro(_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','support']); ti text;
begin
  delete from public.support_macros where id = _id returning title into ti;
  if ti is null then raise exception 'canned reply not found' using errcode = 'P0002'; end if;
  perform private.admin_audit('support_macro_delete', 'support_macro', _id::text, jsonb_build_object('title', ti));
  return jsonb_build_object('ok', true);
end $$;
comment on function public.admin_support_delete_macro(uuid) is 'admin-console: delete a canned reply (super_admin, admin, support)';

revoke execute on function
  public.admin_support_list(text, text, text, integer, text, boolean, integer, integer), public.admin_support_get(uuid),
  public.admin_support_staff(), public.admin_support_assign(uuid, uuid), public.admin_support_reply(uuid, text, text),
  public.admin_support_note(uuid, text), public.admin_support_update(uuid, text, integer, text), public.admin_support_stats(integer),
  public.admin_support_macros(), public.admin_support_save_macro(uuid, text, text, text), public.admin_support_delete_macro(uuid)
  from public, anon;
grant execute on function
  public.admin_support_list(text, text, text, integer, text, boolean, integer, integer), public.admin_support_get(uuid),
  public.admin_support_staff(), public.admin_support_assign(uuid, uuid), public.admin_support_reply(uuid, text, text),
  public.admin_support_note(uuid, text), public.admin_support_update(uuid, text, integer, text), public.admin_support_stats(integer),
  public.admin_support_macros(), public.admin_support_save_macro(uuid, text, text, text), public.admin_support_delete_macro(uuid)
  to authenticated;

notify pgrst, 'reload schema';
