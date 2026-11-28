-- Alienbook production readiness — migration 2/8: platform foundation
-- Additive only: new schema `private` (helpers not exposed through the Data API), new columns
-- with safe defaults, new tables, backfills computed from existing rows. Nothing is deleted.
-- Compatible with the daily content automation, which inserts rows into transmissions/follows
-- as `postgres` with explicit created_at values and updates counters directly.
-- Rollback: supabase/rollback/20261129000100_platform_foundation.down.sql

create extension if not exists pg_trgm with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ───────────────────────────── profiles ─────────────────────────────
alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists banner_url text,
  add column if not exists location text,
  add column if not exists links jsonb not null default '[]'::jsonb,
  add column if not exists is_protected boolean not null default false,
  add column if not exists is_test boolean not null default false,
  add column if not exists account_status text not null default 'active',
  add column if not exists suspended_until timestamptz,
  add column if not exists status_reason text,
  add column if not exists followers_count integer not null default 0,
  add column if not exists following_count integer not null default 0,
  add column if not exists posts_count integer not null default 0,
  add column if not exists last_active_at timestamptz,
  add column if not exists handle_changed_at timestamptz;

do $$ begin
  alter table public.profiles add constraint profiles_account_status_check
    check (account_status in ('active','suspended','banned','deactivated'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_links_is_array check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 5);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 280) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_display_name_len check (char_length(display_name) between 1 and 50) not valid;
exception when duplicate_object then null; end $$;

create index if not exists idx_profiles_handle_trgm on public.profiles using gin (handle extensions.gin_trgm_ops);
create index if not exists idx_profiles_display_trgm on public.profiles using gin (display_name extensions.gin_trgm_ops);
create index if not exists idx_profiles_created on public.profiles (created_at desc);
create index if not exists idx_profiles_is_demo on public.profiles (is_demo);

-- ─────────────────────────── transmissions ──────────────────────────
alter table public.transmissions
  add column if not exists root_id uuid,
  add column if not exists root_author_id uuid,
  add column if not exists quote_of uuid,
  add column if not exists reply_count integer not null default 0,
  add column if not exists edited_at timestamptz,
  add column if not exists edit_count integer not null default 0,
  add column if not exists deleted_at timestamptz,
  add column if not exists moderation_state text not null default 'visible',
  add column if not exists moderated_at timestamptz,
  add column if not exists moderated_by uuid,
  add column if not exists moderation_reason text,
  add column if not exists inserted_at timestamptz not null default now(),
  add column if not exists search_tsv tsvector generated always as (to_tsvector('simple', coalesce(content, ''))) stored;

do $$ begin
  alter table public.transmissions add constraint transmissions_moderation_state_check
    check (moderation_state in ('visible','hidden','removed'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.transmissions add constraint transmissions_quote_of_fkey
    foreign key (quote_of) references public.transmissions(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.transmissions add constraint transmissions_post_type_check
    check (post_type in ('text','image','video','link','poll','quote','repost','burst','reel','beam')) not valid;
exception when duplicate_object then null; end $$;

-- Backfill: rows inserted before this column existed have no real insert time; use created_at.
update public.transmissions set inserted_at = created_at where inserted_at > created_at and inserted_at >= now() - interval '1 minute';

-- Backfill thread roots (iterative: a reply's root is its parent's root, or its parent).
with recursive chain as (
  select id, id as root_id, author_id as root_author_id from public.transmissions where parent_id is null
  union all
  select t.id, c.root_id, c.root_author_id from public.transmissions t join chain c on t.parent_id = c.id
)
update public.transmissions t set root_id = case when c.root_id = t.id then null else c.root_id end,
       root_author_id = c.root_author_id
  from chain c where c.id = t.id and (t.root_author_id is distinct from c.root_author_id or t.root_id is distinct from nullif(c.root_id, t.id));

-- Replies inherit the audience of their thread root so permissions follow the original post.
update public.transmissions r set visibility = p.visibility
  from public.transmissions p where r.root_id = p.id and r.visibility <> p.visibility;

-- reply_count = number of direct replies (the same definition X/Threads use on a card).
update public.transmissions t set reply_count = c.n
  from (select parent_id, count(*)::int n from public.transmissions where parent_id is not null group by parent_id) c
 where c.parent_id = t.id and t.reply_count <> c.n;

create index if not exists idx_transmissions_feed on public.transmissions (created_at desc, id desc) where parent_id is null;
create index if not exists idx_transmissions_author_feed on public.transmissions (author_id, created_at desc, id desc);
create index if not exists idx_transmissions_root on public.transmissions (root_id, created_at);
create index if not exists idx_transmissions_parent_created on public.transmissions (parent_id, created_at, id);
create index if not exists idx_transmissions_inserted on public.transmissions (inserted_at desc);
create index if not exists idx_transmissions_tag_feed on public.transmissions (frequency_tag, created_at desc) where parent_id is null;
create index if not exists idx_transmissions_search on public.transmissions using gin (search_tsv);
create index if not exists idx_transmissions_content_trgm on public.transmissions using gin (content extensions.gin_trgm_ops);
create index if not exists idx_transmissions_quote_of on public.transmissions (quote_of) where quote_of is not null;
create index if not exists idx_transmissions_moderation on public.transmissions (moderation_state) where moderation_state <> 'visible';

-- Edit history (users can see that a post was edited; staff can review prior versions).
create table if not exists public.transmission_revisions (
  id uuid primary key default gen_random_uuid(),
  transmission_id uuid not null references public.transmissions(id) on delete cascade,
  content text not null,
  media_urls text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists idx_transmission_revisions_tid on public.transmission_revisions (transmission_id, created_at desc);

-- ───────────────────────────── reactions ────────────────────────────
-- Resonate (like) keeps the cosmic glyph the user picked (✦ resonate, 🔥 ignite, 🌌 awe, 😆 laugh).
alter table public.reactions add column if not exists variant text;
do $$ begin
  alter table public.reactions add constraint reactions_variant_check
    check (variant is null or variant in ('resonate','ignite','awe','laugh'));
exception when duplicate_object then null; end $$;
create index if not exists idx_reactions_user_type on public.reactions (user_id, type, created_at desc);

-- ───────────────────────────── follows ──────────────────────────────
alter table public.follows add column if not exists inserted_at timestamptz not null default now();
update public.follows set inserted_at = coalesce(created_at, inserted_at) where inserted_at >= now() - interval '1 minute';
create index if not exists idx_follows_follower on public.follows (follower_id, created_at desc);

update public.profiles p set
  followers_count = coalesce((select count(*) from public.follows f where f.following_id = p.id), 0),
  following_count = coalesce((select count(*) from public.follows f where f.follower_id = p.id), 0),
  posts_count     = coalesce((select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is null and t.deleted_at is null), 0);

create table if not exists public.follow_requests (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);
create index if not exists idx_follow_requests_target on public.follow_requests (target_id, created_at desc);

-- Protected accounts: keep profiles.is_protected in sync with privacy_settings.protected_account.
update public.profiles p set is_protected = true
  from public.privacy_settings s where s.user_id = p.id and s.protected_account and not p.is_protected;

-- ─────────────────────────── notifications ──────────────────────────
alter table public.notifications
  add column if not exists actor_id uuid references public.profiles(id) on delete cascade,
  add column if not exists entity_id uuid,
  add column if not exists entity_type text,
  add column if not exists read_at timestamptz,
  add column if not exists dedupe_key text;
create unique index if not exists uq_notifications_dedupe on public.notifications (user_id, dedupe_key) where dedupe_key is not null;
create index if not exists idx_notifications_user_created on public.notifications (user_id, created_at desc);
create index if not exists idx_notifications_unread on public.notifications (user_id) where read = false;

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  follows boolean not null default true,
  reactions boolean not null default true,
  replies boolean not null default true,
  mentions boolean not null default true,
  reposts boolean not null default true,
  messages boolean not null default true,
  communities boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── mentions & hashtags ──────────────────────
create table if not exists public.mentions (
  transmission_id uuid not null references public.transmissions(id) on delete cascade,
  mentioned_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (transmission_id, mentioned_id)
);
create index if not exists idx_mentions_mentioned on public.mentions (mentioned_id, created_at desc);

create table if not exists public.transmission_hashtags (
  transmission_id uuid not null references public.transmissions(id) on delete cascade,
  tag text not null check (tag ~ '^[a-z0-9_]{1,50}$'),
  created_at timestamptz not null,
  primary key (transmission_id, tag)
);
create index if not exists idx_hashtags_tag_created on public.transmission_hashtags (tag, created_at desc);
create index if not exists idx_hashtags_created on public.transmission_hashtags (created_at desc);

insert into public.transmission_hashtags (transmission_id, tag, created_at)
select t.id, lower(m[1]), t.created_at
  from public.transmissions t, lateral regexp_matches(t.content, '#([A-Za-z0-9_]{1,50})', 'g') m
 where t.deleted_at is null
on conflict do nothing;

-- ───────────────────────────── link previews ────────────────────────
create table if not exists public.link_previews (
  url_hash text primary key,
  url text not null,
  title text,
  description text,
  image_url text,
  site_name text,
  fetched_at timestamptz not null default now(),
  status text not null default 'ok'
);

-- ───────────────────── reports, moderation, appeals ─────────────────
alter table public.reports
  add column if not exists priority smallint not null default 2,
  add column if not exists assigned_to uuid references public.profiles(id) on delete set null,
  add column if not exists resolved_by uuid references public.profiles(id) on delete set null,
  add column if not exists resolved_at timestamptz,
  add column if not exists resolution text,
  add column if not exists resolution_note text,
  add column if not exists target_owner_id uuid;
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('transmission','profile','channel','comment','message','community'));
create index if not exists idx_reports_status on public.reports (status, created_at desc);
create index if not exists idx_reports_target on public.reports (target_type, target_id);
create unique index if not exists uq_reports_open_per_reporter on public.reports (reporter_id, target_type, target_id) where status in ('open','reviewing');

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  target_type text not null,
  target_id text not null,
  action text not null,
  reason text,
  report_id uuid references public.reports(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_moderation_actions_target on public.moderation_actions (target_type, target_id, created_at desc);

create table if not exists public.moderation_appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  action_id uuid references public.moderation_actions(id) on delete set null,
  target_type text not null,
  target_id text not null,
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open','upheld','overturned')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz not null default now()
);
create unique index if not exists uq_appeal_open on public.moderation_appeals (user_id, target_type, target_id) where status = 'open';

-- ─────────────────────────── communities ────────────────────────────
alter table public.communities add column if not exists status text not null default 'active';
do $$ begin
  alter table public.communities add constraint communities_status_check check (status in ('active','suspended','archived'));
exception when duplicate_object then null; end $$;
alter table public.communities add column if not exists member_count integer not null default 0;
update public.communities c set member_count = (select count(*) from public.community_members m where m.community_id = c.id);

create table if not exists public.community_bans (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  banned_by uuid references public.profiles(id) on delete set null,
  reason text,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);
create table if not exists public.community_join_requests (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  message text,
  created_at timestamptz not null default now(),
  primary key (community_id, user_id)
);

-- ───────────────────────────── messaging ────────────────────────────
alter table public.conversation_members
  add column if not exists request_state text not null default 'accepted';
do $$ begin
  alter table public.conversation_members add constraint conversation_members_request_state_check
    check (request_state in ('accepted','pending','declined'));
exception when duplicate_object then null; end $$;
alter table public.conversations add column if not exists dm_key text;
create unique index if not exists uq_conversations_dm_key on public.conversations (dm_key) where dm_key is not null;
create index if not exists idx_messages_conversation_created on public.messages (conversation_id, created_at desc);
create index if not exists idx_conversation_members_user on public.conversation_members (user_id);

-- ───────────────────────── RBAC, audit, settings ─────────────────────
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_roles text[] not null default '{}',
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  result text not null default 'ok',
  created_at timestamptz not null default now()
);
create index if not exists idx_admin_audit_created on public.admin_audit_log (created_at desc);
create index if not exists idx_admin_audit_actor on public.admin_audit_log (actor_id, created_at desc);

create table if not exists public.app_settings (
  key text primary key check (key ~ '^[a-z0-9_.]{2,64}$'),
  value jsonb not null,
  is_public boolean not null default false,
  description text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value, is_public, description) values
  ('registration.open', 'true', true, 'New sign-ups are allowed'),
  ('content.max_post_chars', '2200', true, 'Maximum characters per transmission (matches the transmissions_content_check constraint)'),
  ('content.edit_window_hours', '24', true, 'How long after posting an author may edit'),
  ('media.max_image_mb', '10', true, 'Maximum image upload size'),
  ('media.max_video_mb', '50', true, 'Maximum video upload size'),
  ('limits.posts_per_hour', '30', false, 'Rate limit: top-level posts per user per hour'),
  ('limits.replies_per_hour', '120', false, 'Rate limit: replies per user per hour'),
  ('limits.reactions_per_hour', '600', false, 'Rate limit: reactions per user per hour'),
  ('limits.follows_per_hour', '120', false, 'Rate limit: follows per user per hour'),
  ('limits.reports_per_day', '30', false, 'Rate limit: reports per user per day'),
  ('limits.messages_per_hour', '300', false, 'Rate limit: messages per user per hour'),
  ('security.require_staff_mfa', 'true', false, 'Staff RPCs require an aal2 (MFA) session'),
  ('moderation.auto_hide_reports', '5', false, 'Distinct reporters needed before a post is auto-hidden pending review'),
  ('features.ads', 'false', true, 'Ads Manager and served ads'),
  ('features.ali', 'false', true, 'Ali assistant (requires a configured AI backend)'),
  ('features.calls', 'false', true, 'Voice/video calls (requires TURN servers)'),
  ('features.dating', 'true', true, 'Soul Match'),
  ('features.games', 'true', true, 'Games and leaderboards'),
  ('features.academy', 'true', true, 'Alienbook Academy channels')
on conflict (key) do nothing;

-- ─────────────────────── analytics & automation ─────────────────────
create table if not exists public.user_activity_days (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  actions integer not null default 1,
  primary key (user_id, day)
);
create index if not exists idx_user_activity_day on public.user_activity_days (day);

-- Karma (Frequency): count real resonate/transmit reaction rows as well as votes. Demo posts carry
-- large historical counters with no reaction rows; those counters are deliberately NOT karma.
create or replace view public.karma_events with (security_invoker = on) as
  select t.author_id as recipient_id, v.user_id as giver_id, 'post'::text as facet, t.community_id, 3::numeric as base_points, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id
   where v.value = 1 and t.parent_id is null and v.user_id <> t.author_id
  union all
  select t.author_id, v.user_id, 'comment'::text, t.community_id, 2::numeric, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id
   where v.value = 1 and t.parent_id is not null and v.user_id <> t.author_id
  union all
  select p.author_id, c.author_id, 'helpfulness'::text, p.community_id, 3::numeric, c.created_at
    from public.transmissions c join public.transmissions p on p.id = c.parent_id
   where c.author_id <> p.author_id
  union all
  select t.author_id, v.user_id, 'curator'::text, t.community_id, 2::numeric, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id
   where v.value = 1 and t.parent_id is null and v.user_id <> t.author_id
     and (coalesce(t.link_url, '') <> '' or (t.media_urls is not null and array_length(t.media_urls, 1) > 0))
  union all
  select f.following_id, f.follower_id, 'resonators'::text, null::uuid, 5::numeric, f.created_at
    from public.follows f where f.follower_id <> f.following_id
  union all
  select t.author_id, r.user_id, case when t.parent_id is null then 'post' else 'comment' end, t.community_id,
         case when t.parent_id is null then 3::numeric else 2::numeric end, r.created_at
    from public.reactions r join public.transmissions t on t.id = r.transmission_id
   where r.type = 'resonate' and r.user_id <> t.author_id
  union all
  select t.author_id, r.user_id, 'curator'::text, t.community_id, 2::numeric, r.created_at
    from public.reactions r join public.transmissions t on t.id = r.transmission_id
   where r.type = 'transmit' and r.user_id <> t.author_id;
