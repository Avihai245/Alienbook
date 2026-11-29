-- Phase 2 · Profile & personal area.
--   1. Insights: daily per-being rollup (public.insights_daily) fed by small event triggers and a lazy,
--      index-backed roll-up of post views; owner-only RPCs creator_analytics / post_insights; a privacy-safe
--      profile-visit counter (record_profile_visit — counts visits, never stores who visited).
--   2. Profile privacy: get_profile exposes viewer.blocked_by / can_follow / can_message / limited and returns a
--      reduced card to blocked viewers and for restricted accounts; get_follow_list honours the same rules.
--   3. Notifications: write-time group_key + grouped read RPC; unread counts and mark-read work on groups.
--   4. export_my_data: adds everything personal from this phase (guards for tables other workstreams own).
-- Re-runnable. Rollback: supabase/rollback/20261130000500_personal_area.down.sql (restores behaviour, keeps data).

-- ═════════════════════════════════════════════════════════════════════════════════════════════════
-- 1. INSIGHTS
-- ═════════════════════════════════════════════════════════════════════════════════════════════════

-- Views carry their post's author so one being's views are a single index range (author_id, created_at)
-- instead of one probe per post. Filled by a BEFORE INSERT trigger; never client-supplied (post_views has
-- no INSERT grant — rows are only written by record_post_view(s)).
alter table public.post_views add column if not exists author_id uuid;
comment on column public.post_views.author_id is 'Denormalised transmissions.author_id at view time (insights range scans). Set by trigger.';

create or replace function private.post_views_set_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := (select t.author_id from public.transmissions t where t.id = new.transmission_id);
  return new;
end $$;
drop trigger if exists post_views_set_author on public.post_views;
create trigger post_views_set_author before insert on public.post_views
  for each row execute function private.post_views_set_author();

update public.post_views pv set author_id = t.author_id
  from public.transmissions t
 where t.id = pv.transmission_id and pv.author_id is null and t.author_id is not null;

-- one author's views in a period: views by day, reach (distinct viewers), top posts — index-only
create index if not exists idx_post_views_author_time on public.post_views (author_id, created_at desc)
  include (viewer_id, transmission_id) where author_id is not null;
-- one post's views by day (per-post insights)
create index if not exists idx_post_views_tid_time on public.post_views (transmission_id, created_at desc) include (viewer_id);

create table if not exists public.insights_daily (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  views integer not null default 0,
  viewers integer not null default 0,
  resonate integer not null default 0,
  activate integer not null default 0,
  transmit integer not null default 0,
  codex integer not null default 0,
  replies integer not null default 0,
  quotes integer not null default 0,
  followers_gained integer not null default 0,
  followers_lost integer not null default 0,
  profile_visits integer not null default 0,
  primary key (user_id, day)
);
comment on table public.insights_daily is
  'Per-being, per-UTC-day aggregates for the owner''s Insights. Counts only (no viewer identities). Read through creator_analytics(); no direct grants.';
alter table public.insights_daily enable row level security;
revoke all on public.insights_daily from public, anon, authenticated;
grant all on public.insights_daily to service_role;

create table if not exists private.insights_state (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  views_through date,            -- closed UTC days of post views already rolled into insights_daily
  backfilled_at timestamptz      -- history that predates the event triggers has been folded in
);
revoke all on private.insights_state from public, anon, authenticated;

-- One-day dedupe tokens for profile visits: sha256(visitor, profile, day). Not reversible to a list of
-- visitors by the profile owner or through any API; purged after the day has passed.
create table if not exists private.profile_visit_tokens (
  token bytea primary key,
  day date not null
);
create index if not exists idx_profile_visit_tokens_day on private.profile_visit_tokens (day);
revoke all on private.profile_visit_tokens from public, anon, authenticated;

-- Adds _delta to one counter of (_uid, _day). Skips beings whose profile row is gone (account deletion cascade).
create or replace function private.insights_bump(_uid uuid, _day date, _what text, _delta integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if _uid is null or _day is null or coalesce(_delta, 0) = 0 or not private.not_deleting(_uid) then return; end if;
  insert into public.insights_daily as d (user_id, day, resonate, activate, transmit, codex, replies, quotes, followers_gained, followers_lost, profile_visits)
  select p.id, _day,
         greatest(0, case when _what = 'resonate' then _delta else 0 end), greatest(0, case when _what = 'activate' then _delta else 0 end),
         greatest(0, case when _what = 'transmit' then _delta else 0 end), greatest(0, case when _what = 'codex' then _delta else 0 end),
         greatest(0, case when _what = 'replies' then _delta else 0 end), greatest(0, case when _what = 'quotes' then _delta else 0 end),
         greatest(0, case when _what = 'followers_gained' then _delta else 0 end), greatest(0, case when _what = 'followers_lost' then _delta else 0 end),
         greatest(0, case when _what = 'profile_visits' then _delta else 0 end)
    from public.profiles p where p.id = _uid
  on conflict (user_id, day) do update set
    resonate = greatest(0, d.resonate + case when _what = 'resonate' then _delta else 0 end),
    activate = greatest(0, d.activate + case when _what = 'activate' then _delta else 0 end),
    transmit = greatest(0, d.transmit + case when _what = 'transmit' then _delta else 0 end),
    codex = greatest(0, d.codex + case when _what = 'codex' then _delta else 0 end),
    replies = greatest(0, d.replies + case when _what = 'replies' then _delta else 0 end),
    quotes = greatest(0, d.quotes + case when _what = 'quotes' then _delta else 0 end),
    followers_gained = greatest(0, d.followers_gained + case when _what = 'followers_gained' then _delta else 0 end),
    followers_lost = greatest(0, d.followers_lost + case when _what = 'followers_lost' then _delta else 0 end),
    profile_visits = greatest(0, d.profile_visits + case when _what = 'profile_visits' then _delta else 0 end);
end $$;

revoke all on function private.insights_bump(uuid, date, text, integer) from public, anon, authenticated;

-- Reactions received (by others) on the day they were given; removing a reaction takes it back off that day.
create or replace function private.insights_reactions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a uuid; r public.reactions;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.type::text not in ('resonate', 'activate', 'transmit', 'codex') then return null; end if;
  select t.author_id into a from public.transmissions t where t.id = r.transmission_id;
  if a is null or a = r.user_id then return null; end if;
  perform private.insights_bump(a, (coalesce(r.created_at, now()) at time zone 'utc')::date, r.type::text, case when tg_op = 'DELETE' then -1 else 1 end);
  return null;
end $$;
drop trigger if exists insights_reactions on public.reactions;
create trigger insights_reactions after insert or delete on public.reactions
  for each row execute function private.insights_reactions();

-- Replies and quotes received (by others), on the day they were written; deleting one takes it back.
create or replace function private.insights_transmissions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t public.transmissions; sign integer; a uuid; d date;
begin
  if tg_op = 'INSERT' then
    if new.deleted_at is not null then return null; end if;
    t := new; sign := 1;
  elsif tg_op = 'UPDATE' then
    if (old.deleted_at is null) = (new.deleted_at is null) then return null; end if;
    t := new; sign := case when new.deleted_at is null then 1 else -1 end;
  else
    if old.deleted_at is not null then return null; end if;
    t := old; sign := -1;
  end if;
  d := (coalesce(t.created_at, now()) at time zone 'utc')::date;
  if t.parent_id is not null then
    select p.author_id into a from public.transmissions p where p.id = t.parent_id;
    if a is not null and a is distinct from t.author_id then perform private.insights_bump(a, d, 'replies', sign); end if;
  end if;
  if t.quote_of is not null then
    select q.author_id into a from public.transmissions q where q.id = t.quote_of;
    if a is not null and a is distinct from t.author_id then perform private.insights_bump(a, d, 'quotes', sign); end if;
  end if;
  return null;
end $$;
drop trigger if exists insights_transmissions_ins on public.transmissions;
create trigger insights_transmissions_ins after insert on public.transmissions
  for each row when (new.parent_id is not null or new.quote_of is not null) execute function private.insights_transmissions();
drop trigger if exists insights_transmissions_upd on public.transmissions;
create trigger insights_transmissions_upd after update of deleted_at on public.transmissions
  for each row when (new.parent_id is not null or new.quote_of is not null) execute function private.insights_transmissions();
drop trigger if exists insights_transmissions_del on public.transmissions;
create trigger insights_transmissions_del after delete on public.transmissions
  for each row when (old.parent_id is not null or old.quote_of is not null) execute function private.insights_transmissions();

-- Followers gained on the day of the follow, followers lost on the day of the unfollow (events, so the
-- growth curve is real: followers(day) = followers(now) − Σ(gained − lost) of later days).
create or replace function private.insights_follows() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.insights_bump(new.following_id, (coalesce(new.created_at, now()) at time zone 'utc')::date, 'followers_gained', 1);
  else
    perform private.insights_bump(old.following_id, (now() at time zone 'utc')::date, 'followers_lost', 1);
  end if;
  return null;
end $$;
drop trigger if exists insights_follows on public.follows;
create trigger insights_follows after insert or delete on public.follows
  for each row execute function private.insights_follows();

-- Brings one being's rollup up to date. Cheap after the first call:
--   • history from before the triggers existed is folded in once (never lowers a counter);
--   • post views of closed UTC days are rolled up from the (author_id, created_at) index, only the days
--     that are still missing. Today's views are always read live by the caller.
create or replace function private.insights_refresh(_uid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; st private.insights_state;
begin
  if _uid is null then return; end if;
  insert into private.insights_state (user_id) values (_uid) on conflict (user_id) do nothing;
  select * into st from private.insights_state where user_id = _uid for update;

  if st.backfilled_at is null then
    insert into public.insights_daily as d (user_id, day, resonate, activate, transmit, codex)
    select _uid, (r.created_at at time zone 'utc')::date,
           count(*) filter (where r.type = 'resonate'), count(*) filter (where r.type = 'activate'),
           count(*) filter (where r.type = 'transmit'), count(*) filter (where r.type = 'codex')
      from public.transmissions t join public.reactions r on r.transmission_id = t.id
     where t.author_id = _uid and r.user_id <> _uid and r.created_at is not null
       and r.type in ('resonate', 'activate', 'transmit', 'codex')
     group by 2
    on conflict (user_id, day) do update set
      resonate = greatest(d.resonate, excluded.resonate), activate = greatest(d.activate, excluded.activate),
      transmit = greatest(d.transmit, excluded.transmit), codex = greatest(d.codex, excluded.codex);

    insert into public.insights_daily as d (user_id, day, replies)
    select _uid, (c.created_at at time zone 'utc')::date, count(*)
      from public.transmissions t join public.transmissions c on c.parent_id = t.id
     where t.author_id = _uid and c.author_id is distinct from _uid and c.deleted_at is null and c.created_at is not null
     group by 2
    on conflict (user_id, day) do update set replies = greatest(d.replies, excluded.replies);

    insert into public.insights_daily as d (user_id, day, quotes)
    select _uid, (c.created_at at time zone 'utc')::date, count(*)
      from public.transmissions t join public.transmissions c on c.quote_of = t.id
     where t.author_id = _uid and c.author_id is distinct from _uid and c.deleted_at is null and c.created_at is not null
     group by 2
    on conflict (user_id, day) do update set quotes = greatest(d.quotes, excluded.quotes);

    insert into public.insights_daily as d (user_id, day, followers_gained)
    select _uid, (coalesce(f.created_at, f.inserted_at) at time zone 'utc')::date, count(*)
      from public.follows f where f.following_id = _uid
     group by 2
    on conflict (user_id, day) do update set followers_gained = greatest(d.followers_gained, excluded.followers_gained);

    update private.insights_state set backfilled_at = now() where user_id = _uid;
  end if;

  if st.views_through is null or st.views_through < today - 1 then
    insert into public.insights_daily as d (user_id, day, views, viewers)
    select _uid, (pv.created_at at time zone 'utc')::date, count(*), count(distinct pv.viewer_id)
      from public.post_views pv
     where pv.author_id = _uid and pv.viewer_id is distinct from _uid
       and pv.created_at < (today::timestamp at time zone 'utc')
       and (st.views_through is null or pv.created_at >= ((st.views_through + 1)::timestamp at time zone 'utc'))
     group by 2
    on conflict (user_id, day) do update set views = greatest(d.views, excluded.views), viewers = greatest(d.viewers, excluded.viewers);
    update private.insights_state set views_through = today - 1 where user_id = _uid;
  end if;
end $$;
revoke all on function private.insights_refresh(uuid) from public, anon, authenticated;

-- Owner-only dashboard. Same name and argument as before (the screen already calls it); the result is a
-- superset of the old shape. Everything is the caller's own data: there is no target parameter.
create or replace function public.creator_analytics(_days integer default 28) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid());
  d integer := least(greatest(coalesce(_days, 28), 7), 90);
  today date := (now() at time zone 'utc')::date;
  since date; prev_since date;
  t_today timestamptz; t_since timestamptz;
  me public.profiles;
  today_views integer; today_viewers integer;
  win_views bigint; reach bigint; exact boolean;
  cap constant integer := 200000;      -- raw rows scanned at most for reach / top posts in one call
  win jsonb; prev jsonb; series jsonb; top jsonb; all_views bigint; win_posts integer;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into me from public.profiles where id = v;
  if me.id is null then raise exception 'profile not found' using errcode = 'P0002'; end if;
  since := today - (d - 1); prev_since := since - d;
  t_today := today::timestamp at time zone 'utc'; t_since := since::timestamp at time zone 'utc';

  perform private.insights_refresh(v);

  select count(*), count(distinct pv.viewer_id) into today_views, today_viewers
    from public.post_views pv where pv.author_id = v and pv.created_at >= t_today and pv.viewer_id is distinct from v;

  select coalesce(sum(i.views), 0) + today_views into all_views from public.insights_daily i where i.user_id = v and i.day < today;
  select coalesce(sum(i.views), 0) + today_views into win_views from public.insights_daily i where i.user_id = v and i.day >= since and i.day < today;

  exact := win_views <= cap;
  if exact then
    select count(distinct pv.viewer_id) into reach
      from public.post_views pv where pv.author_id = v and pv.created_at >= t_since and pv.viewer_id is distinct from v;
  end if;

  select count(*) into win_posts from public.transmissions t
   where t.author_id = v and t.parent_id is null and t.deleted_at is null and t.created_at >= t_since;

  select jsonb_build_object(
           'posts', win_posts, 'views', win_views, 'reach', reach,
           'profile_visits', coalesce(sum(i.profile_visits), 0),
           'replies', coalesce(sum(i.replies), 0), 'quotes', coalesce(sum(i.quotes), 0),
           'new_followers', coalesce(sum(i.followers_gained), 0), 'lost_followers', coalesce(sum(i.followers_lost), 0),
           'reactions', jsonb_build_object('resonate', coalesce(sum(i.resonate), 0), 'activate', coalesce(sum(i.activate), 0),
                                           'transmit', coalesce(sum(i.transmit), 0), 'codex', coalesce(sum(i.codex), 0)),
           'engagements', coalesce(sum(i.resonate + i.activate + i.transmit + i.codex + i.replies + i.quotes), 0))
    into win from public.insights_daily i where i.user_id = v and i.day >= since;

  select jsonb_build_object(
           'views', coalesce(sum(i.views), 0), 'profile_visits', coalesce(sum(i.profile_visits), 0),
           'replies', coalesce(sum(i.replies), 0), 'new_followers', coalesce(sum(i.followers_gained), 0),
           'lost_followers', coalesce(sum(i.followers_lost), 0),
           'engagements', coalesce(sum(i.resonate + i.activate + i.transmit + i.codex + i.replies + i.quotes), 0))
    into prev from public.insights_daily i where i.user_id = v and i.day >= prev_since and i.day < since;

  select jsonb_agg(jsonb_build_object(
           'day', z.day, 'views', z.views, 'viewers', z.viewers, 'reactions', z.reactions, 'replies', z.replies,
           'new_followers', z.gained, 'lost_followers', z.lost, 'profile_visits', z.visits, 'followers', z.followers)
           order by z.day)
    into series
    from (select x.*,
                 -- followers at the end of that day = followers now − net change of all later days
                 greatest(0, me.followers_count - coalesce(sum(x.gained - x.lost) over (order by x.day desc rows between unbounded preceding and 1 preceding), 0)) as followers
            from (select g.day::date as day,
                         case when g.day::date = today then today_views else coalesce(i.views, 0) end as views,
                         case when g.day::date = today then today_viewers else coalesce(i.viewers, 0) end as viewers,
                         coalesce(i.resonate + i.activate + i.transmit + i.codex, 0) as reactions,
                         coalesce(i.replies, 0) as replies, coalesce(i.followers_gained, 0) as gained, coalesce(i.followers_lost, 0) as lost,
                         coalesce(i.profile_visits, 0) as visits
                    from generate_series(since::timestamp, today::timestamp, interval '1 day') g(day)
                    left join public.insights_daily i on i.user_id = v and i.day = g.day::date) x) z;

  if exact then
    -- most viewed in the period, whenever they were published
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'excerpt', left(t.content, 140), 'created_at', t.created_at, 'media', coalesce(cardinality(t.media_urls), 0),
             'is_reply', t.parent_id is not null, 'views', tv.n, 'views_total', coalesce(s.views, 0),
             'reactions', coalesce(t.resonate_count, 0) + coalesce(t.activate_count, 0) + coalesce(t.transmit_count, 0),
             'saves', coalesce(t.codex_count, 0), 'replies', t.reply_count) order by tv.n desc, t.created_at desc), '[]'::jsonb)
      into top
      from (select pv.transmission_id, count(*) as n from public.post_views pv
             where pv.author_id = v and pv.created_at >= t_since and pv.viewer_id is distinct from v
             group by 1 order by 2 desc limit 5) tv
      join public.transmissions t on t.id = tv.transmission_id and t.deleted_at is null
      left join public.transmission_stats s on s.transmission_id = t.id;
  else
    -- very large accounts: rank what was published in the period by lifetime views (O(posts in period))
    select coalesce(jsonb_agg(x.j order by x.views desc, x.created_at desc), '[]'::jsonb) into top
      from (select jsonb_build_object(
                     'id', t.id, 'excerpt', left(t.content, 140), 'created_at', t.created_at, 'media', coalesce(cardinality(t.media_urls), 0),
                     'is_reply', false, 'views', coalesce(s.views, 0), 'views_total', coalesce(s.views, 0),
                     'reactions', coalesce(t.resonate_count, 0) + coalesce(t.activate_count, 0) + coalesce(t.transmit_count, 0),
                     'saves', coalesce(t.codex_count, 0), 'replies', t.reply_count) as j, coalesce(s.views, 0) as views, t.created_at
              from public.transmissions t left join public.transmission_stats s on s.transmission_id = t.id
             where t.author_id = v and t.parent_id is null and t.deleted_at is null and t.created_at >= t_since
             order by coalesce(s.views, 0) desc, t.created_at desc limit 5) x;
  end if;

  return jsonb_build_object(
    'days', d, 'since', since, 'generated_at', now(),
    'totals', jsonb_build_object('posts', me.posts_count, 'views', all_views, 'followers', me.followers_count, 'following', me.following_count,
                                 -- kept for the previous screen version
                                 'replies', (select coalesce(sum(i.replies), 0) from public.insights_daily i where i.user_id = v),
                                 'reactions', (select jsonb_build_object('resonate', coalesce(sum(i.resonate), 0), 'activate', coalesce(sum(i.activate), 0),
                                                 'transmit', coalesce(sum(i.transmit), 0), 'codex', coalesce(sum(i.codex), 0))
                                                 from public.insights_daily i where i.user_id = v)),
    'window', win || jsonb_build_object(
        'net_followers', (win ->> 'new_followers')::bigint - (win ->> 'lost_followers')::bigint,
        'engagement_rate', case when win_views > 0 then round(((win ->> 'engagements')::numeric / win_views) * 100, 2) end),
    'previous', prev,
    'reach_exact', exact, 'top_basis', case when exact then 'views_in_period' else 'published_in_period' end,
    'series', coalesce(series, '[]'::jsonb),
    'top_posts', top);
end $$;
revoke all on function public.creator_analytics(integer) from public, anon;
grant execute on function public.creator_analytics(integer) to authenticated;

-- Insights for one of the caller's own transmissions (post or reply). Anything else: the same refusal,
-- whether the id does not exist or belongs to someone else.
create or replace function public.post_insights(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid()); t public.transmissions;
  today date := (now() at time zone 'utc')::date; since date;
  total bigint; views bigint; viewers bigint; exact boolean; series jsonb; rx jsonb; n_replies bigint; n_quotes bigint;
  cap constant integer := 200000;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into t from public.transmissions where id = _id;
  if t.id is null or t.author_id is distinct from v then
    raise exception 'insights are only available for your own transmissions' using errcode = '42501';
  end if;
  select coalesce(s.views, 0) into total from public.transmission_stats s where s.transmission_id = _id;
  total := coalesce(total, 0);
  exact := total <= cap;
  since := greatest(today - 27, (t.created_at at time zone 'utc')::date);
  if exact then
    select count(*), count(distinct pv.viewer_id) into views, viewers
      from public.post_views pv where pv.transmission_id = _id and pv.viewer_id is distinct from v;
  else
    views := total;
  end if;
  select jsonb_agg(jsonb_build_object('day', g.day::date, 'views', coalesce(x.n, 0)) order by g.day) into series
    from generate_series(since::timestamp, today::timestamp, interval '1 day') g(day)
    left join (select (pv.created_at at time zone 'utc')::date as day, count(*) as n from public.post_views pv
                where pv.transmission_id = _id and pv.viewer_id is distinct from v
                  and pv.created_at >= (since::timestamp at time zone 'utc')
                group by 1) x on x.day = g.day::date;
  select jsonb_build_object(
           'resonate', count(*) filter (where r.type = 'resonate'), 'activate', count(*) filter (where r.type = 'activate'),
           'transmit', count(*) filter (where r.type = 'transmit'), 'codex', count(*) filter (where r.type = 'codex'),
           'dissonance', count(*) filter (where r.type = 'dissonance'),
           'variants', jsonb_build_object(
             'resonate', count(*) filter (where r.type = 'resonate' and coalesce(r.variant, 'resonate') = 'resonate'),
             'ignite', count(*) filter (where r.type = 'resonate' and r.variant = 'ignite'),
             'awe', count(*) filter (where r.type = 'resonate' and r.variant = 'awe'),
             'laugh', count(*) filter (where r.type = 'resonate' and r.variant = 'laugh')))
    into rx from public.reactions r where r.transmission_id = _id and r.user_id <> v;
  select count(*) into n_replies from public.transmissions c where c.parent_id = _id and c.author_id is distinct from v and c.deleted_at is null;
  select count(*) into n_quotes from public.transmissions c where c.quote_of = _id and c.author_id is distinct from v and c.deleted_at is null;
  return jsonb_build_object(
    'id', t.id, 'excerpt', left(t.content, 280), 'created_at', t.created_at, 'visibility', t.visibility,
    'is_reply', t.parent_id is not null, 'is_burst', coalesce(t.is_burst, false), 'deleted', t.deleted_at is not null,
    'media', coalesce(cardinality(t.media_urls), 0),
    'views', views, 'viewers', viewers, 'reach_exact', exact,
    'reactions', rx, 'replies', n_replies, 'quotes', n_quotes,
    'engagements', (rx ->> 'resonate')::bigint + (rx ->> 'activate')::bigint + (rx ->> 'transmit')::bigint + (rx ->> 'codex')::bigint + n_replies + n_quotes,
    'engagement_rate', case when views > 0 then round((((rx ->> 'resonate')::bigint + (rx ->> 'activate')::bigint + (rx ->> 'transmit')::bigint
                                + (rx ->> 'codex')::bigint + n_replies + n_quotes)::numeric / views) * 100, 2) end,
    'since', since, 'series', coalesce(series, '[]'::jsonb));
end $$;
revoke all on function public.post_insights(uuid) from public, anon;
grant execute on function public.post_insights(uuid) to authenticated;

-- Counts a profile visit for the profile's owner: once per signed-in visitor per UTC day, never for the owner
-- themselves, never across a block. Stores a one-day hash for dedupe, not a (visitor, profile) row.
create or replace function public.record_profile_visit(_handle text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); pid uuid; today date := (now() at time zone 'utc')::date; n integer;
begin
  if v is null or _handle is null then return; end if;
  select p.id into pid from public.profiles p where lower(p.handle) = lower(btrim(_handle, '@ '));
  if pid is null or pid = v or private.is_blocked_pair(v, pid) or not private.is_active_user(v) then return; end if;
  insert into private.profile_visit_tokens (token, day)
  values (pg_catalog.sha256(convert_to(v::text || ':' || pid::text || ':' || today::text, 'UTF8')), today)
  on conflict (token) do nothing;
  get diagnostics n = row_count;
  if n = 0 then return; end if;
  perform private.insights_bump(pid, today, 'profile_visits', 1);
  -- amortised purge of tokens whose day is over (bounded work per call)
  delete from private.profile_visit_tokens where token in (select token from private.profile_visit_tokens where day < today limit 200);
end $$;
revoke all on function public.record_profile_visit(text) from public, anon;
grant execute on function public.record_profile_visit(text) to authenticated;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════
-- 2. PROFILE PRIVACY
-- ═════════════════════════════════════════════════════════════════════════════════════════════════

-- viewer.blocked_by   the profile's owner blocked the viewer (QA-13)
-- viewer.limited      the viewer gets the reduced card: handle, name, avatar only (blocked viewers; and anyone
--                     looking at a suspended / banned / deactivated account, whose avatar is hidden too)
-- viewer.can_follow / can_message / can_view_lists   what the buttons and lists may offer; the write RPCs
--                     (follow_user, start_conversation, get_follow_list, feeds) enforce the same rules.
create or replace function public.get_profile(_handle text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := (select auth.uid()); p public.profiles; j jsonb;
  me boolean; i_block boolean; blocked_by boolean; st text; restricted boolean; limited boolean;
  f boolean; fb boolean; dm text; can_view boolean;
begin
  select * into p from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if p.id is null then return null; end if;
  me := coalesce(p.id = v, false);
  i_block := v is not null and exists (select 1 from public.blocks b where b.blocker_id = v and b.blocked_id = p.id);
  blocked_by := v is not null and exists (select 1 from public.blocks b where b.blocker_id = p.id and b.blocked_id = v);
  st := private.effective_status(p.account_status, p.suspended_until);
  restricted := not me and st <> 'active';
  limited := not me and (blocked_by or restricted);
  f := private.follows(v, p.id);
  fb := not limited and private.follows(p.id, v);
  can_view := me or (not i_block and not limited and (not p.is_protected or f));
  dm := coalesce(private.who_can(p.id, 'dm'), 'everyone');

  j := private.profile_json(p);
  if limited then
    j := j || jsonb_build_object('bio', null, 'mission', null, 'frequency', null, 'profile_link', null, 'links', '[]'::jsonb,
                                 'location', null, 'banner_url', null, 'followers_count', 0, 'following_count', 0, 'posts_count', 0);
    if restricted then j := j || jsonb_build_object('avatar_url', null); end if;
  end if;

  return j || jsonb_build_object(
    'viewer', jsonb_build_object(
      'is_me', me,
      'following', f,
      'followed_by', fb,
      'requested', v is not null and exists (select 1 from public.follow_requests r where r.requester_id = v and r.target_id = p.id),
      'blocked', i_block,
      'blocked_by', blocked_by,
      'muted', v is not null and exists (select 1 from public.mutes m where m.muter_id = v and m.target_type = 'being' and m.target = p.id::text),
      'limited', limited,
      'can_view_posts', can_view,
      'can_view_lists', can_view,
      'can_follow', v is not null and not me and not i_block and not limited,
      'can_message', v is not null and not me and not p.is_demo and not i_block and not limited
                     and (dm = 'everyone' or (dm in ('following', 'followed') and private.follows(p.id, v)))),
    'pinned_id', case when can_view then (select t.id from public.transmissions t
                                           where t.author_id = p.id and t.pinned and t.parent_id is null and t.deleted_at is null limit 1) end);
end $$;
revoke all on function public.get_profile(text) from public;
grant execute on function public.get_profile(text) to anon, authenticated;

-- Whether a being's account is currently restricted (suspended / banned / deactivated). Callable by any
-- role: get_follow_list runs with the caller's rights and may not read profiles.suspended_until itself.
create or replace function private.profile_is_restricted(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.effective_status(p.account_status, p.suspended_until) <> 'active' from public.profiles p where p.id = _uid), false);
$$;
revoke all on function private.profile_is_restricted(uuid) from public;
grant execute on function private.profile_is_restricted(uuid) to anon, authenticated, service_role;

-- Follower / following lists follow the profile's visibility: hidden across a block, for restricted
-- accounts, and for protected accounts unless the viewer is an approved follower. ('private' + 'reason'
-- tell the screen why the list is empty.) Beings in a block relation with the viewer are left out of any
-- list. Still SECURITY INVOKER: the follows RLS policy keeps deciding which edges a viewer may see.
create or replace function public.get_follow_list(_handle text, _kind text default 'followers', _before timestamptz default null, _limit integer default 40)
returns jsonb language plpgsql stable set search_path = '' as $$
declare v uuid := (select auth.uid()); pid uuid; prot boolean; items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  select p.id, p.is_protected into pid, prot from public.profiles p where lower(p.handle) = lower(btrim(_handle, '@ '));
  if pid is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  if pid is distinct from v then
    if v is not null and private.is_blocked_pair(v, pid) then return jsonb_build_object('items', '[]'::jsonb, 'private', true, 'reason', 'blocked'); end if;
    if private.profile_is_restricted(pid) then return jsonb_build_object('items', '[]'::jsonb, 'private', true, 'reason', 'unavailable'); end if;
    if prot and not private.follows(v, pid) then return jsonb_build_object('items', '[]'::jsonb, 'private', true, 'reason', 'protected'); end if;
  end if;
  with page as (
    select f.created_at, case when _kind = 'following' then f.following_id else f.follower_id end as uid from public.follows f
     where (case when _kind = 'following' then f.follower_id else f.following_id end) = pid
       and (_before is null or f.created_at < _before)
     order by f.created_at desc limit lim
  )
  select jsonb_agg(private.pj(x.uid) || jsonb_build_object('viewer_following', private.follows(v, x.uid), 'followed_at', x.created_at) order by x.created_at desc)
           filter (where v is null or not private.is_blocked_pair(v, x.uid)),
         count(*), min(x.created_at) into items, n, last_at from page x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
end $$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════
-- 3. NOTIFICATIONS: grouping
-- ═════════════════════════════════════════════════════════════════════════════════════════════════

-- Rows that belong together share a group_key, set when the row is written: reactions / activations /
-- reposts per transmission, new followers per UTC day. Everything else stays single (replies, mentions,
-- quotes and system notices each carry their own text and link).
-- Exactly one row of a group — its newest — is the group's head (is_head). Ungrouped rows are their own
-- head. The list and the unread badge read heads only, through partial indexes, so a transmission with
-- 100 000 reactions costs the same to list and to count as one with a single reaction.
-- Invariant kept by the triggers and by mark_notifications_read: a group has unread rows ⇔ its head is
-- unread (new rows arrive unread and become the head; reading marks the whole group).
alter table public.notifications add column if not exists group_key text;
alter table public.notifications add column if not exists is_head boolean not null default true;
comment on column public.notifications.group_key is 'Rows with the same (user_id, group_key) are shown as one grouped notification. Set by trigger.';
comment on column public.notifications.is_head is 'True for ungrouped rows and for the newest row of a group. Maintained by triggers.';

create or replace function private.notifications_group_key() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.group_key := case
    when new.type in ('reaction', 'resonate') and new.entity_id is not null then 'reaction:' || new.entity_id
    when new.type in ('activate', 'repost') and new.entity_id is not null then new.type || ':' || new.entity_id
    when new.type in ('new_follower', 'follow') then 'new_follower:' || to_char(coalesce(new.created_at, now()) at time zone 'utc', 'YYYY-MM-DD')
    else null end;
  if new.group_key is null then
    new.is_head := true;
  else
    -- one writer per group at a time, so two concurrent arrivals cannot both stay head
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text || '|' || new.group_key, 42));
    -- the newest row leads; on an exact tie the row being written wins
    new.is_head := not exists (
      select 1 from public.notifications y
       where y.user_id = new.user_id and y.group_key = new.group_key and y.id <> new.id
         and y.created_at > coalesce(new.created_at, now()));
  end if;
  return new;
end $$;
drop trigger if exists notifications_group_key on public.notifications;
create trigger notifications_group_key before insert or update of created_at, type, entity_id on public.notifications
  for each row execute function private.notifications_group_key();

create or replace function private.notifications_head_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.group_key is not null and old.is_head and private.not_deleting(old.user_id) then
      update public.notifications n set is_head = true
       where n.id = (select y.id from public.notifications y
                      where y.user_id = old.user_id and y.group_key = old.group_key
                      order by y.created_at desc, y.id desc limit 1)
         and not n.is_head;
    end if;
    return null;
  end if;
  if tg_op = 'UPDATE' and old.group_key is not null and old.is_head and old.group_key is distinct from new.group_key then
    -- the row moved to another group (a re-sent "followed you" on a later day): its old group needs a head
    update public.notifications n set is_head = true
     where n.id = (select y.id from public.notifications y
                    where y.user_id = old.user_id and y.group_key = old.group_key and y.id <> new.id
                    order by y.created_at desc, y.id desc limit 1)
       and not n.is_head;
  end if;
  if new.group_key is not null then
    if new.is_head then
      update public.notifications n set is_head = false
       where n.user_id = new.user_id and n.group_key = new.group_key and n.is_head and n.id <> new.id;
    elsif tg_op = 'UPDATE' and old.is_head then
      -- the head was moved back in time: the newest remaining row leads
      update public.notifications n set is_head = true
       where n.id = (select y.id from public.notifications y
                      where y.user_id = new.user_id and y.group_key = new.group_key
                      order by y.created_at desc, y.id desc limit 1)
         and not n.is_head;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists notifications_head_sync on public.notifications;
create trigger notifications_head_sync after insert or update of created_at, type, entity_id on public.notifications
  for each row execute function private.notifications_head_sync();
drop trigger if exists notifications_head_sync_del on public.notifications;
create trigger notifications_head_sync_del after delete on public.notifications
  for each row execute function private.notifications_head_sync();

-- existing rows (the BEFORE trigger does not fire: none of its columns is assigned)
update public.notifications n set group_key = case
    when n.type in ('reaction', 'resonate') then 'reaction:' || n.entity_id
    when n.type in ('activate', 'repost') then n.type || ':' || n.entity_id
    else 'new_follower:' || to_char(coalesce(n.created_at, now()) at time zone 'utc', 'YYYY-MM-DD') end
 where n.group_key is null
   and ((n.type in ('reaction', 'resonate', 'activate', 'repost') and n.entity_id is not null) or n.type in ('new_follower', 'follow'));
update public.notifications n
   set is_head = h.head, read = case when h.head and h.any_unread then false else n.read end,
       read_at = case when h.head and h.any_unread then null else n.read_at end
  from (select x.id,
               row_number() over (partition by x.user_id, x.group_key order by x.created_at desc nulls last, x.id desc) = 1 as head,
               bool_or(not coalesce(x.read, false)) over (partition by x.user_id, x.group_key) as any_unread
          from public.notifications x where x.group_key is not null) h
 where h.id = n.id and (n.is_head is distinct from h.head or (h.head and h.any_unread and coalesce(n.read, false)));

-- members of one group, newest first (actor previews, counts)
create index if not exists idx_notifications_group on public.notifications (user_id, group_key, created_at desc, id desc)
  include (actor_id) where group_key is not null;
-- the current head of a group (demotion when a newer row arrives)
create index if not exists idx_notifications_group_head on public.notifications (user_id, group_key) where group_key is not null and is_head;
-- the list: heads, newest first
create index if not exists idx_notifications_heads on public.notifications (user_id, created_at desc, id desc) where is_head;
-- the badge: unread heads
create index if not exists idx_notifications_unread_heads on public.notifications (user_id) where is_head and read = false;

-- One item per group (its head) or per ungrouped notification, newest first. A grouped item with more
-- than one being carries group = { count (distinct beings), actors (3 newest) }.
create or replace function public.get_notifications(_filter text default 'all', _before timestamptz default null, _limit integer default 40)
returns jsonb language plpgsql stable set search_path = '' as $$
declare v uuid := (select auth.uid()); items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  if v is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  with page as (
    select x.* from public.notifications x
     where x.user_id = v and x.is_head and (_before is null or x.created_at < _before)
       and (_filter = 'all' or (_filter = 'mentions' and x.type in ('mention','reply','comment','quote')) or (_filter = 'unread' and x.read = false))
     order by x.created_at desc, x.id desc limit lim
  )
  select jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'read', coalesce(p.read, false), 'created_at', p.created_at,
           'entity_type', p.entity_type, 'entity_id', p.entity_id, 'payload', p.payload,
           'actor', private.pj(p.actor_id), 'group_key', p.group_key,
           'group', case when p.group_key is not null and g.actors_n > 1
                         then jsonb_build_object('count', g.actors_n, 'actors', coalesce(g.actors, '[]'::jsonb)) end)
           order by p.created_at desc, p.id desc),
         count(*), min(p.created_at) into items, n, last_at
    from page p
    left join lateral (
      select (select count(distinct y.actor_id) from public.notifications y where y.user_id = v and y.group_key = p.group_key) as actors_n,
             (select jsonb_agg(private.pj(z.actor_id) order by z.created_at desc, z.id desc)
                from (select w.actor_id, w.created_at, w.id from public.notifications w
                       where w.user_id = v and w.group_key = p.group_key and w.actor_id is not null
                       order by w.created_at desc, w.id desc limit 3) z) as actors
    ) g on p.group_key is not null;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
end $$;

-- Marking a grouped item read marks every member of its group, so the badge and the list always agree.
-- Returns the number of list items (heads) that became read.
create or replace function public.mark_notifications_read(_ids uuid[] default null) returns integer
language plpgsql set search_path = '' as $$
declare n integer; uid uuid := (select auth.uid());
begin
  if uid is null then return 0; end if;
  with done as (
    update public.notifications x set read = true, read_at = now()
     where x.user_id = uid and x.read is distinct from true
       and (_ids is null or x.id = any(_ids)
            or x.group_key in (select g.group_key from public.notifications g
                                where g.user_id = uid and g.id = any(_ids) and g.group_key is not null))
    returning x.is_head)
  select count(*) filter (where is_head) into n from done;
  return n;
end $$;

-- The notifications badge counts exactly what the list shows as unread: unread heads.
create or replace function public.get_unread_counts() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(*) from public.notifications n
                       where n.user_id = (select auth.uid()) and n.is_head and n.read = false and n.type not in ('message','message_request')),
    'messages', (select count(*) from public.conversation_members cm
                   join public.messages m on m.conversation_id = cm.conversation_id
                  where cm.user_id = (select auth.uid()) and m.sender_id <> cm.user_id and m.created_at > cm.last_read_at
                    and cm.request_state <> 'declined'),
    'message_requests', (select count(*) from public.conversation_members cm where cm.user_id = (select auth.uid()) and cm.request_state = 'pending'),
    'follow_requests', (select count(*) from public.follow_requests r where r.target_id = (select auth.uid())));
$$;

-- ═════════════════════════════════════════════════════════════════════════════════════════════════
-- 4. DATA EXPORT
-- ═════════════════════════════════════════════════════════════════════════════════════════════════

-- Everything personal the platform holds about the caller, and nothing about anyone else. Sections for
-- tables that other Phase 2 migrations create are added only when the table exists (to_regclass) and are
-- run with EXECUTE, so this function works whatever subset of those migrations is installed.
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); result jsonb; extra jsonb;
begin
  if v is null then return null; end if;
  result := jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u where u.id = v),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v),
    'privacy_settings', (select to_jsonb(s) from public.privacy_settings s where s.user_id = v),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n where n.user_id = v),
    'transmissions', coalesce((select jsonb_agg(to_jsonb(t) - 'search_tsv' order by t.created_at) from public.transmissions t where t.author_id = v), '[]'),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', r.transmission_id, 'type', r.type, 'variant', r.variant, 'created_at', r.created_at)) from public.reactions r where r.user_id = v), '[]'),
    'following', coalesce((select jsonb_agg(jsonb_build_object('id', f.following_id, 'since', f.created_at)) from public.follows f where f.follower_id = v), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('id', f.follower_id, 'since', f.created_at)) from public.follows f where f.following_id = v), '[]'),
    'follow_requests_sent', coalesce((select jsonb_agg(jsonb_build_object('target', r.target_id, 'at', r.created_at)) from public.follow_requests r where r.requester_id = v), '[]'),
    'blocks', coalesce((select jsonb_agg(b.blocked_id) from public.blocks b where b.blocker_id = v), '[]'),
    'mutes', coalesce((select jsonb_agg(jsonb_build_object('type', m.target_type, 'target', m.target)) from public.mutes m where m.muter_id = v), '[]'),
    'communities', coalesce((select jsonb_agg(jsonb_build_object('community_id', c.community_id, 'role', c.role, 'since', c.created_at)) from public.community_members c where c.user_id = v), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at)) from public.reports r where r.reporter_id = v), '[]'),
    'appeals', coalesce((select jsonb_agg(to_jsonb(a) - 'decided_by') from public.moderation_appeals a where a.user_id = v), '[]'),
    'messages_note', 'Direct messages are end-to-end encrypted; the server only holds ciphertext, exported here as stored.',
    'messages', coalesce((select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'created_at', m.created_at, 'ciphertext', m.ciphertext, 'nonce', m.nonce)) from public.messages m where m.sender_id = v), '[]'),
    'oracle_messages', coalesce((select jsonb_agg(jsonb_build_object('role', o.role, 'content', o.content, 'created_at', o.created_at)) from public.oracle_messages o where o.user_id = v), '[]'),
    'avatar', (select to_jsonb(a) from public.avatars a where a.user_id = v limit 1),
    'lesson_progress', coalesce((select jsonb_agg(to_jsonb(l) - 'user_id') from public.lesson_progress l where l.user_id = v), '[]'),
    'academy_unlocks', coalesce((select jsonb_agg(jsonb_build_object('channel_id', c.channel_id, 'since', c.created_at)) from public.channel_members c where c.user_id = v), '[]'),
    'game_scores', coalesce((select jsonb_agg(jsonb_build_object('game', g.game, 'score', g.score, 'at', g.created_at)) from public.game_scores g where g.user_id = v), '[]'),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'acquired_at', i.acquired_at)) from public.user_inventory i where i.user_id = v), '[]'),
    'missions', coalesce((select jsonb_agg(to_jsonb(um) - 'user_id') from public.user_missions um where um.user_id = v), '[]'),
    'dating_profile', (select to_jsonb(d) - 'user_id' from public.dating_profiles d where d.user_id = v),
    'dating_likes_sent', coalesce((select jsonb_agg(jsonb_build_object('likee', d.likee, 'at', d.created_at)) from public.dating_likes d where d.liker = v), '[]'),
    'membership_waitlist', coalesce((select jsonb_agg(jsonb_build_object('tier', w.tier, 'at', w.created_at)) from public.membership_waitlist w where w.user_id = v), '[]'),
    'activity_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'actions', d.actions)) from public.user_activity_days d where d.user_id = v), '[]'));

  -- ── Phase 2: personal area ──
  result := result || jsonb_build_object(
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('type', n.type, 'created_at', n.created_at, 'read', n.read, 'actor_id', n.actor_id,
                                 'entity_type', n.entity_type, 'entity_id', n.entity_id, 'payload', n.payload) order by n.created_at)
                               from public.notifications n where n.user_id = v), '[]'),
    'insights_note', 'insights_daily holds daily totals about your own content (counts only). Alienbook does not store who visited your profile.',
    'insights_daily', coalesce((select jsonb_agg(to_jsonb(i) - 'user_id' order by i.day) from public.insights_daily i where i.user_id = v), '[]'),
    'post_views', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', pv.transmission_id, 'at', pv.created_at) order by pv.created_at)
                              from public.post_views pv where pv.viewer_id = v), '[]'),
    'follow_requests_received', coalesce((select jsonb_agg(jsonb_build_object('requester', r.requester_id, 'at', r.created_at)) from public.follow_requests r where r.target_id = v), '[]'));

  -- ── Phase 2: other workstreams' tables (present only when their migration is installed) ──
  if to_regclass('public.story_views') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''transmission_id'', s.transmission_id, ''at'', s.viewed_at) order by s.viewed_at), ''[]'') from public.story_views s where s.viewer_id = $1'
      into extra using v;
    result := result || jsonb_build_object('story_views', extra);
  end if;

  if to_regclass('public.key_backups') is not null then
    -- that a backup exists and when it was made; never the wrapped key, its verifier or KDF parameters
    -- (an allow-list over the row, so a column the messaging workstream adds later is never exported by accident)
    execute $q$
      select coalesce(jsonb_agg((select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(k)) e
                                  where e.key in ('method', 'version', 'key_fingerprint', 'created_at', 'updated_at'))), '[]'::jsonb)
        from public.key_backups k where k.user_id = $1 $q$
      into extra using v;
    result := result || jsonb_build_object('message_key_backups', extra);
  end if;

  -- Support desk (20261130000300): that workstream owns the shape — the caller's requests with the public
  -- thread; internal notes, assignees and staff identities never leave the desk.
  if to_regprocedure('private.support_export(uuid)') is not null then
    execute 'select private.support_export($1)' into extra using v;
    result := result || jsonb_build_object('support_requests', coalesce(extra, '[]'::jsonb));
  end if;

  -- Business Manager (20261130000200): which businesses I belong to and my role there. The business's own
  -- records (billing, campaigns, invoices) belong to the business and are exported from Business Manager.
  if to_regclass('public.business_members') is not null and to_regclass('public.businesses') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('business_id', m.business_id, 'business', b.name, 'role', m.role, 'since', m.created_at)
                                order by m.created_at), '[]'::jsonb)
        from public.business_members m left join public.businesses b on b.id = m.business_id
       where m.user_id = $1 $q$
      into extra using v;
    result := result || jsonb_build_object('business_memberships', extra);
  end if;
  if to_regclass('public.business_invitations') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('business_id', i.business_id, 'role', i.role, 'status', i.status, 'at', i.created_at)
                                order by i.created_at), '[]'::jsonb)
        from public.business_invitations i where i.invitee_id = $1 and i.status = 'pending' $q$
      into extra using v;
    -- open invitations (accepted ones are memberships above); index idx_business_invitations_invitee
    result := result || jsonb_build_object('business_invitations_pending', extra);
  end if;
  -- Ads seen by me (Business/Ads, 20261130000200): only what describes my own activity. Never the advertiser's
  -- cost, billing flags, invalid-click reasons or staff resolution notes. Each query uses a (user_id|reporter_id,
  -- created_at) index.
  if to_regclass('public.ad_hidden') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', h.campaign_id, ''at'', h.created_at) order by h.created_at), ''[]'') from public.ad_hidden h where h.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ads_hidden', extra);
  end if;
  if to_regclass('public.ad_reports') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''creative_id'', r.creative_id, ''reason'', r.reason, ''details'', r.details, ''status'', r.status,
                                  ''at'', r.created_at, ''resolved_at'', r.resolved_at) order by r.created_at), ''[]'') from public.ad_reports r where r.reporter_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ads_reported', extra);
  end if;
  if to_regclass('public.ad_impressions') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', i.campaign_id, ''creative_id'', i.creative_id, ''at'', i.created_at) order by i.created_at), ''[]'') from public.ad_impressions i where i.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ad_impressions', extra);
  end if;
  if to_regclass('public.ad_clicks') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', c.campaign_id, ''creative_id'', c.creative_id, ''at'', c.created_at) order by c.created_at), ''[]'') from public.ad_clicks c where c.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ad_clicks', extra);
  end if;

  if to_regclass('public.ad_accounts') is not null
     and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'ad_accounts' and c.column_name = 'owner_id') then
    execute 'select coalesce(jsonb_agg(to_jsonb(a)), ''[]'') from public.ad_accounts a where a.owner_id = $1' into extra using v;
    result := result || jsonb_build_object('ad_accounts', extra);
  end if;

  return result;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
