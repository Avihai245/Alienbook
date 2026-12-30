-- Launch core: one daily loop (read, listen, play), only real engagement counts, living rooms, and launch guards.

-- 1) Engagement is only ever what people did ------------------------------------------------------------------------
-- An automation outside this repository writes Guide posts with invented like counts straight into the table (about
-- 118,000 likes with no reaction behind them between 25 and 28 December). Every new row now starts at zero for every
-- writer; the reaction and reply triggers are the only way up.
create or replace function private.engagement_starts_at_zero() returns trigger language plpgsql set search_path = '' as $$
begin
  new.resonate_count := 0; new.activate_count := 0; new.transmit_count := 0;
  new.codex_count := 0; new.dissonance_count := 0; new.reply_count := 0;
  return new;
end $$;
drop trigger if exists transmissions_zero_engagement on public.transmissions;
create trigger transmissions_zero_engagement before insert on public.transmissions
  for each row execute function private.engagement_starts_at_zero();

update public.transmissions t set
  resonate_count = r.resonate, activate_count = r.activate, transmit_count = r.transmit, codex_count = r.codex, dissonance_count = r.dissonance
from (
  select t2.id,
         count(x.id) filter (where x.type::text = 'resonate') resonate, count(x.id) filter (where x.type::text = 'activate') activate,
         count(x.id) filter (where x.type::text = 'transmit') transmit, count(x.id) filter (where x.type::text = 'codex') codex,
         count(x.id) filter (where x.type::text = 'dissonance') dissonance
    from public.transmissions t2 left join public.reactions x on x.transmission_id = t2.id group by t2.id
) r
where r.id = t.id
  and (t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.dissonance_count)
      is distinct from (r.resonate, r.activate, r.transmit, r.codex, r.dissonance);

-- 2) Practice: listening and playing count, like reading ------------------------------------------------------------
-- A session is opened by the server and closed by the server. Listening counts after 3 minutes, a game after 30
-- seconds of play. Each earns 3 karma once a day, inside the same 30-a-day learning cap, and keeps the same streak.
alter table public.learning_events drop constraint if exists learning_events_kind_check;
alter table public.learning_events add constraint learning_events_kind_check check (kind in ('read', 'quiz', 'practice'));
alter table public.learning_events drop constraint if exists learning_events_ref_check;
alter table public.learning_events add constraint learning_events_ref_check
  check (ref ~ '^(wire|archive|timeline|lesson|atlas|practice):[A-Za-z0-9_.:-]{1,120}$');

create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('listen', 'play')),
  item text not null check (item ~ '^[A-Za-z0-9_-]{1,40}$'),
  seconds int not null default 0 check (seconds between 0 and 14400),
  started_at timestamptz not null default now()
);
create index if not exists practice_sessions_user on public.practice_sessions (user_id, started_at desc);
alter table public.practice_sessions enable row level security;
drop policy if exists practice_sessions_own on public.practice_sessions;
create policy practice_sessions_own on public.practice_sessions for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.practice_sessions from anon, authenticated;
grant select on public.practice_sessions to authenticated;

create or replace function public.start_practice(_kind text, _item text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); sid uuid;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if not private.is_active_user(uid) then raise exception 'account is not active' using errcode = '42501'; end if;
  if _kind is null or _kind not in ('listen', 'play') then raise exception 'bad kind' using errcode = '22023'; end if;
  if _kind = 'play' and not exists (select 1 from public.game_catalog where key = _item and active) then raise exception 'unknown game' using errcode = '22023'; end if;
  perform private.rate_limit('practice sessions this hour',
    (select count(*) from public.practice_sessions where user_id = uid and started_at > now() - interval '1 hour'), 240);
  insert into public.practice_sessions (user_id, kind, item) values (uid, _kind, _item) returning id into sid;
  return sid;
end $$;
revoke all on function public.start_practice(text, text) from public, anon;
grant execute on function public.start_practice(text, text) to authenticated;

-- Reports how long the session has run (never more than the clock allows). Safe to call again as it goes on.
create or replace function public.log_practice(_id uuid, _seconds int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); s public.practice_sessions; secs int; pts int; today int; inserted boolean := false; r text;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learning:' || uid::text, 0));
  select * into s from public.practice_sessions where id = _id and user_id = uid for update;
  if not found then raise exception 'unknown session' using errcode = '22023'; end if;
  secs := greatest(s.seconds, least(greatest(coalesce(_seconds, 0), 0), extract(epoch from now() - s.started_at)::int, 14400));
  update public.practice_sessions set seconds = secs where id = s.id;
  if secs >= (case s.kind when 'listen' then 180 else 30 end) and private.is_active_user(uid) then
    r := 'practice:' || s.kind || '-' || to_char(now() at time zone 'utc', 'YYYYMMDD');
    select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
    pts := greatest(0, least(3, 30 - today));
    insert into public.learning_events (user_id, ref, kind, points) values (uid, r, 'practice', pts)
      on conflict do nothing returning true into inserted;
  end if;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $$;
revoke all on function public.log_practice(uuid, int) from public, anon;
grant execute on function public.log_practice(uuid, int) to authenticated;

create or replace function public.my_practice() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'listen_minutes', coalesce(sum(seconds) filter (where kind = 'listen'), 0) / 60,
    'listen_minutes_week', coalesce(sum(seconds) filter (where kind = 'listen' and started_at > now() - interval '7 days'), 0) / 60,
    'rounds', count(*) filter (where kind = 'play' and seconds >= 30))
  from public.practice_sessions where user_id = (select auth.uid());
$$;
revoke all on function public.my_practice() from public, anon;
grant execute on function public.my_practice() to authenticated;

-- 3) Reading is worth more than testing: a finished read earns 3, a finished quick check earns 1 whatever the score.
-- Refs must exist, so invented ones cannot earn.
create or replace function public.record_learning(_ref text, _kind text, _score integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); pts int; today int; inserted boolean := false; k text := split_part(coalesce(_ref, ''), ':', 1);
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if not private.is_active_user(uid) then raise exception 'account is not active' using errcode = '42501'; end if;
  if _kind is null or _kind not in ('read', 'quiz') then raise exception 'bad kind'; end if;
  if _ref is null or _ref !~ '^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$' then raise exception 'bad ref'; end if;
  if k in ('wire', 'archive', 'timeline') and not exists (select 1 from public.briefs where ref = _ref and status = 'done') then
    raise exception 'unknown piece';
  end if;
  if k = 'lesson' and not exists (select 1 from public.channels c where c.id::text = split_part(_ref, ':', 2)) then raise exception 'unknown piece'; end if;
  if k = 'atlas' and not (split_part(_ref, ':', 2) = any (enum_range(null::public.species_type)::text[])) then raise exception 'unknown piece'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learning:' || uid::text, 0));   -- parallel calls cannot pass the daily cap
  pts := case when _kind = 'read' then 3 else 1 end;
  select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
  pts := greatest(0, least(pts, 30 - today));
  insert into public.learning_events (user_id, ref, kind, points, score)
  values (uid, _ref, _kind, pts, case when _kind = 'quiz' then greatest(0, least(coalesce(_score, 0), 3)) end)
  on conflict do nothing returning true into inserted;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $$;

-- Engaged players finish many short rounds an hour.
update public.app_settings set value = '120' where key = 'limits.game_scores_per_hour' and value::text = '30';

-- 4) Living rooms ---------------------------------------------------------------------------------------------------
-- The Guide desk already shares nine researched pieces a day. Each one now also lands in the room it belongs to.
create or replace function private.room_for(_ref text) returns uuid language sql stable set search_path = '' as $$
  select c.id from public.communities c where c.status = 'active' and c.slug = case
    when _ref like 'wire:%' then (select case w.topic when 'space' then 'sky-watch' when 'frontier' then 'ancient-records' else 'the-record' end
                                    from public.wire_items w where w.id::text = substr(_ref, 6))
    when _ref like 'archive:%' or _ref like 'timeline:%' then 'the-record'
    when _ref like 'lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e04:%' then 'mind-practice'
    when _ref ~ '^lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e0[123]:' then 'ancient-records'
    when _ref ~ '^lesson:(420ba07a|6ddb3491|1174170f)-' then 'sky-watch'
    else 'the-record' end
$$;
create or replace function private.guide_share_to_room() returns trigger language plpgsql security definer set search_path = '' as $$
declare room uuid := private.room_for(new.ref);
begin
  if room is not null and new.transmission_id is not null then
    update public.transmissions set community_id = room where id = new.transmission_id and community_id is null;
  end if;
  return new;
end $$;
drop trigger if exists guide_shares_room on public.guide_shares;
create trigger guide_shares_room after insert on public.guide_shares for each row execute function private.guide_share_to_room();
update public.transmissions t set community_id = private.room_for(g.ref)
  from public.guide_shares g where g.transmission_id = t.id and t.community_id is null and t.deleted_at is null and private.room_for(g.ref) is not null;

-- 5) For you keeps its order while someone scrolls ------------------------------------------------------------------
-- Page two used to re-rank with page one already marked as seen, so posts slipped between pages. The first page now
-- hands back the time it was built, and views recorded after it do not change the ranking of the next pages.
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('private.viewer_context(uuid)'::regprocedure);
  if position('alienbook.feed_since' in d) = 0 then
    n := replace(d, 'where v.viewer_id = _viewer and v.created_at > now() - interval ''3 days''',
      'where v.viewer_id = _viewer and v.created_at > now() - interval ''3 days'' and v.created_at <= coalesce(nullif(current_setting(''alienbook.feed_since'', true), '''')::timestamptz, now())');
    if n = d then raise exception 'viewer_context changed: patch does not apply'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.get_feed(text,integer,timestamptz,uuid,integer,text,text)'::regprocedure);
  if position('alienbook.feed_since' in d) = 0 then
    n := replace(d, 'if k = ''best'' then', 'if k = ''best'' then
      perform set_config(''alienbook.feed_since'', case when off > 0 and _before is not null then _before::text else '''' end, true);');
    n := replace(n, 'and off + lim <= 600 then jsonb_build_object(''offset'', off + lim) end',
                    'and off + lim <= 600 then jsonb_build_object(''offset'', off + lim, ''before'', case when off > 0 then coalesce(_before, now()) else now() end) end');
    if n not like '%alienbook.feed_since%' or n not like '%''before'', case when off%' then raise exception 'get_feed changed: patch does not apply'; end if;
    execute n;
  end if;
end $do$;

-- 6) Launch guards --------------------------------------------------------------------------------------------------
-- A ceiling for the whole site on paid AI calls, on top of the per-person caps.
insert into public.app_settings (key, value, is_public, description) values
  ('limits.ai_site_per_day', '5000', false, 'Paid AI calls (Ali chats, translations) per kind, for the whole site, per day')
on conflict (key) do nothing;
create index if not exists ai_usage_day_kind on public.ai_usage (day, kind) include (count);
create or replace function public.bump_ai_usage(_kind text, _daily_cap integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare _uid uuid := (select auth.uid()); _n int; _site bigint;
begin
  if _uid is null or _kind is null or _kind not in ('ali', 'translate', 'link_preview') or not private.is_active_user(_uid) then return false; end if;
  if _kind <> 'link_preview' then
    select coalesce(sum(least(count, 10000)), 0) into _site from public.ai_usage where day = (now() at time zone 'utc')::date and kind = _kind;
    if _site >= private.setting_int('limits.ai_site_per_day', 5000) then return false; end if;
  end if;
  insert into public.ai_usage as a (user_id, kind, count) values (_uid, _kind, 1)
  on conflict (user_id, day, kind) do update set count = a.count + 1
    where a.count < greatest(_daily_cap, 0)      -- refused calls do not use up the site's allowance
  returning a.count into _n;
  return _n is not null and _n <= greatest(_daily_cap, 0);
end $$;

create index if not exists post_views_visitor_recent on public.post_views (visitor_key, created_at) where visitor_key is not null;

-- Reports about children go to the top of the queue.
do $do$
declare f regprocedure; d text; n text;
begin
  select p.oid::regprocedure into f from pg_trigger t join pg_proc p on p.oid = t.tgfoid
   where t.tgrelid = 'public.reports'::regclass and not t.tgisinternal and p.prosrc like '%unknown report reason%';
  d := pg_get_functiondef(f);
  if position('child_safety' in d) = 0 then
    n := replace(replace(d, '|scam|other)$', '|scam|child_safety|other)$'), 'in (''violence'',''self_harm'',''sexual'') then 1', 'in (''child_safety'',''violence'',''self_harm'',''sexual'') then 1');
    if n not like '%|child_safety|other)$%' or n not like '%(''child_safety'',''violence''%' then raise exception 'report trigger changed: patch does not apply'; end if;
    execute n;
  end if;
end $do$;

-- A Google sign-up has no chosen username yet: never build a public one from the email address.
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.handle_new_user()'::regprocedure);
  if position('split_part(coalesce(new.email' in d) > 0 then
    n := replace(d, 'split_part(coalesce(new.email, ''''), ''@'', 1)', '''being'' || substr(md5(new.id::text), 1, 8)');
    if n = d then raise exception 'handle_new_user changed: patch does not apply'; end if;
    execute n;
  end if;
end $do$;

-- An invite accepted through Google is credited once, only while the new account is being set up.
create or replace function public.claim_invite(_code text) returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); inviter uuid;
begin
  if uid is null then return false; end if;
  select id into inviter from public.profiles where invite_code is not null and invite_code = nullif(btrim(_code), '') and id <> uid;
  if inviter is null then return false; end if;
  update public.profiles set referred_by = inviter
   where id = uid and referred_by is null and not onboarding_complete and created_at > now() - interval '1 day';
  return found;
end $$;
revoke all on function public.claim_invite(text) from public, anon;
grant execute on function public.claim_invite(text) to authenticated;
