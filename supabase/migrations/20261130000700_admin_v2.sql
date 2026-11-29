-- Admin v2: overview, growth rollups, anomaly rules, restrictions, staff & authenticators, audit export,
-- global jump. Written against the schema after 20261130000600 (needs public.author_signals from
-- 20261130000100_ranking_v2). Re-runnable. Rollback: supabase/rollback/20261130000700_admin_v2.down.sql
--
-- Conventions: every public.admin_* function is SECURITY DEFINER with search_path = '', starts with
-- private.admin_require(roles) (role + approved aal2), is commented 'admin-console: …', revoked from
-- public/anon and granted to authenticated. None of them reads message content.

-- ───────────────────────── 0. settings: anomaly thresholds ─────────────────────────
insert into public.app_settings (key, value, is_public, description) values
  ('anomaly.signup_spike_factor',           '3',   false, 'Attention: signups in the last 24 h count as a spike at this multiple of the 14-day daily average.'),
  ('anomaly.signup_spike_min',              '20',  false, 'Attention: a signup spike needs at least this many signups in 24 h.'),
  ('anomaly.new_account_days',              '3',   false, 'Attention: an account counts as new for this many days after signup.'),
  ('anomaly.new_account_follows_per_hour',  '40',  false, 'Attention: follows in one hour by a new account that count as a mass-follow burst.'),
  ('anomaly.new_account_reactions_per_hour','150', false, 'Attention: reactions in one hour by a new account that count as a reaction burst.'),
  ('anomaly.rate_limit_accounts',           '5',   false, 'Attention: number of accounts at 90% or more of an hourly limit (last hour) that counts as unusual.'),
  ('anomaly.report_surge_reports',          '3',   false, 'Attention: reports in 24 h against one being (their profile or content) that count as a surge.'),
  ('anomaly.duplicate_posts',               '5',   false, 'Attention: identical links or identical text posted this many times in 24 h count as possible spam.'),
  ('anomaly.error_spike_factor',            '3',   false, 'Attention: client errors in the last hour count as a spike at this multiple of the 7-day hourly average.'),
  ('anomaly.error_spike_min',               '10',  false, 'Attention: a client error spike needs at least this many errors in one hour.'),
  ('anomaly.automation_max_gap_hours',      '36',  false, 'Attention: the demo automation counts as failed when no demo row was written for this many hours.'),
  ('anomaly.dm_requests_per_day',           '15',  false, 'Attention: new conversations started by one being in 24 h that count as possible message-request spam.')
on conflict (key) do nothing;

create or replace function private.setting_num(_key text, _default numeric) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare v numeric;
begin
  select (value #>> '{}')::numeric into v from public.app_settings where key = _key;
  return coalesce(v, _default);
exception when others then return _default;       -- a mistyped setting never breaks the console
end $$;
revoke execute on function private.setting_num(text, numeric) from public, anon, authenticated;

-- ───────────────────────── 1. indexes for the new queries ─────────────────────────
create index if not exists rate_events_kind_at on private.rate_events (kind, at desc);
create index if not exists idx_reactions_created on public.reactions (created_at desc);
create index if not exists idx_reports_created on public.reports (created_at desc);
create index if not exists idx_profiles_restricted on public.profiles (account_status) where account_status in ('suspended', 'banned');

-- ───────────────────────── 2. daily rollup ─────────────────────────
-- One row per UTC day and user type. Filled by private.metrics_refresh (idempotent upsert) and read by
-- admin_overview / admin_growth. Activity columns are null before activity tracking started and for
-- demo profiles (automated, they never write activity days). Retention columns stay null until the
-- day they describe has fully elapsed.
create table if not exists private.metrics_daily (
  day          date not null,
  user_type    text not null check (user_type in ('real', 'test', 'demo')),
  signups      integer not null default 0,
  activated    integer,          -- of that day's signups: posted, replied, reacted or followed within 24 h of signing up
  dau          integer,
  wau          integer,          -- distinct active beings in the 7 days ending that day
  mau          integer,          -- … in the 30 days ending that day
  posts        integer not null default 0,
  replies      integer not null default 0,
  reactions    integer not null default 0,
  follows      integer not null default 0,
  creators     integer not null default 0,   -- distinct authors of posts or replies
  interactors  integer not null default 0,   -- distinct beings who posted, replied, reacted or followed
  ret_d1       integer,          -- of that day's signups: active on day +1 / +7 / +30
  ret_d7       integer,
  ret_d30      integer,
  refreshed_at timestamptz not null default now(),
  primary key (day, user_type)
);
alter table private.metrics_daily enable row level security;
revoke all on private.metrics_daily from public, anon, authenticated;

-- Pre-computed lists (top communities, top hashtags, creator concentration) per window and user type.
create table if not exists private.metrics_snapshots (
  key          text not null,
  window_days  integer not null,
  user_type    text not null,
  data         jsonb not null,
  refreshed_at timestamptz not null default now(),
  primary key (key, window_days, user_type)
);
alter table private.metrics_snapshots enable row level security;
revoke all on private.metrics_snapshots from public, anon, authenticated;

create or replace function private.user_bucket(_demo boolean, _test boolean) returns text
language sql immutable set search_path = '' as $$
  select case when coalesce(_demo, false) then 'demo' when coalesce(_test, false) then 'test' else 'real' end;
$$;

-- Recomputes the rollup rows for every day in [_from, _to] (UTC). Safe to run any number of times.
create or replace function private.metrics_refresh(_from date, _to date) returns integer
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; d date; d1 date; lo timestamptz; hi timestamptz; track date; n integer := 0;
begin
  d1 := least(coalesce(_to, today), today);
  d := coalesce(_from, today - 1);
  select min(day) into track from public.user_activity_days;
  while d <= d1 loop
    lo := d::timestamp at time zone 'utc'; hi := (d + 1)::timestamp at time zone 'utc';
    with tx as (
      select t.author_id as uid, t.parent_id is null as top, private.user_bucket(p.is_demo, p.is_test) as b
        from public.transmissions t join public.profiles p on p.id = t.author_id
       where t.inserted_at >= lo and t.inserted_at < hi
    ), rx as (
      select r.user_id as uid, private.user_bucket(p.is_demo, p.is_test) as b
        from public.reactions r join public.profiles p on p.id = r.user_id
       where r.created_at >= lo and r.created_at < hi
    ), fx as (
      select f.follower_id as uid, private.user_bucket(p.is_demo, p.is_test) as b
        from public.follows f join public.profiles p on p.id = f.follower_id
       where f.inserted_at >= lo and f.inserted_at < hi
    ), su as (
      select private.user_bucket(p.is_demo, p.is_test) as b, count(*) as n
        from public.profiles p where p.created_at >= lo and p.created_at < hi group by 1
    ), act as (
      select private.user_bucket(p.is_demo, p.is_test) as b,
             count(distinct a.user_id) filter (where a.day = d) as dau,
             count(distinct a.user_id) filter (where a.day > d - 7) as wau,
             count(distinct a.user_id) as mau
        from public.user_activity_days a join public.profiles p on p.id = a.user_id
       where a.day > d - 30 and a.day <= d group by 1
    ), txa as (select b, count(*) filter (where top) as posts, count(*) filter (where not top) as replies, count(distinct uid) as creators from tx group by b),
       rxa as (select b, count(*) as n from rx group by b),
       fxa as (select b, count(*) as n from fx group by b),
       ia as (select b, count(distinct uid) as n from (select uid, b from tx union all select uid, b from rx union all select uid, b from fx) u group by b)
    insert into private.metrics_daily as m (day, user_type, signups, dau, wau, mau, posts, replies, reactions, follows, creators, interactors, refreshed_at)
    select d, ut.t, coalesce(su.n, 0),
           case when ut.t <> 'demo' and track is not null and d >= track then coalesce(act.dau, 0) end,
           case when ut.t <> 'demo' and track is not null and d >= track then coalesce(act.wau, 0) end,
           case when ut.t <> 'demo' and track is not null and d >= track then coalesce(act.mau, 0) end,
           coalesce(txa.posts, 0), coalesce(txa.replies, 0), coalesce(rxa.n, 0), coalesce(fxa.n, 0), coalesce(txa.creators, 0), coalesce(ia.n, 0), now()
      from (values ('real'), ('test'), ('demo')) ut(t)
      left join su on su.b = ut.t left join act on act.b = ut.t left join txa on txa.b = ut.t
      left join rxa on rxa.b = ut.t left join fxa on fxa.b = ut.t left join ia on ia.b = ut.t
    on conflict (day, user_type) do update set signups = excluded.signups, dau = excluded.dau, wau = excluded.wau, mau = excluded.mau,
      posts = excluded.posts, replies = excluded.replies, reactions = excluded.reactions, follows = excluded.follows,
      creators = excluded.creators, interactors = excluded.interactors, refreshed_at = now();
    n := n + 1; d := d + 1;
  end loop;
  return n;
end $$;

-- Cohort columns (activation, D1/D7/D30) for signup days since _since. A value is written only once
-- the day it describes is over; activation is provisional for the last two days.
create or replace function private.metrics_refresh_cohorts(_since date) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; track date;
begin
  select min(day) into track from public.user_activity_days;
  update private.metrics_daily m set
    activated = (select count(*) from public.profiles p
                  where p.created_at >= (m.day::timestamp at time zone 'utc') and p.created_at < ((m.day + 1)::timestamp at time zone 'utc')
                    and private.user_bucket(p.is_demo, p.is_test) = m.user_type
                    and (exists (select 1 from public.transmissions t where t.author_id = p.id and t.created_at < p.created_at + interval '24 hours')
                      or exists (select 1 from public.reactions r where r.user_id = p.id and r.created_at < p.created_at + interval '24 hours')
                      or exists (select 1 from public.follows f where f.follower_id = p.id and f.created_at < p.created_at + interval '24 hours'))),
    ret_d1 = case when track is not null and m.day >= track and m.day + 1 < today then private.metrics_retained(m.day, m.user_type, 1) end,
    ret_d7 = case when track is not null and m.day >= track and m.day + 7 < today then private.metrics_retained(m.day, m.user_type, 7) end,
    ret_d30 = case when track is not null and m.day >= track and m.day + 30 < today then private.metrics_retained(m.day, m.user_type, 30) end
  where m.day >= _since and m.user_type <> 'demo';
end $$;

create or replace function private.metrics_retained(_day date, _type text, _n integer) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.profiles p
   where p.created_at >= (_day::timestamp at time zone 'utc') and p.created_at < ((_day + 1)::timestamp at time zone 'utc')
     and private.user_bucket(p.is_demo, p.is_test) = _type
     and exists (select 1 from public.user_activity_days a where a.user_id = p.id and a.day = _day + _n);
$$;

-- Top communities, top hashtags and creator concentration for 7- and 30-day windows.
create or replace function private.metrics_refresh_snapshots() returns void
language plpgsql security definer set search_path = '' as $$
declare w integer; ut text; lo timestamptz; j jsonb;
begin
  foreach w in array array[7, 30] loop
    lo := now() - make_interval(days => w);
    foreach ut in array array['real', 'test', 'demo'] loop
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'slug', x.slug, 'name', x.name, 'posts', x.n, 'authors', x.authors) order by x.n desc, x.name), '[]'::jsonb) into j
        from (select c.id, c.slug, c.name, count(*) as n, count(distinct t.author_id) as authors
                from public.transmissions t join public.profiles p on p.id = t.author_id join public.communities c on c.id = t.community_id
               where t.inserted_at >= lo and private.user_bucket(p.is_demo, p.is_test) = ut
               group by c.id, c.slug, c.name order by count(*) desc limit 10) x;
      insert into private.metrics_snapshots (key, window_days, user_type, data) values ('top_communities', w, ut, j)
      on conflict (key, window_days, user_type) do update set data = excluded.data, refreshed_at = now();

      select coalesce(jsonb_agg(jsonb_build_object('tag', x.tag, 'uses', x.n, 'authors', x.authors) order by x.n desc, x.tag), '[]'::jsonb) into j
        from (select h.tag, count(*) as n, count(distinct t.author_id) as authors
                from public.transmission_hashtags h join public.transmissions t on t.id = h.transmission_id join public.profiles p on p.id = t.author_id
               where h.created_at >= lo and private.user_bucket(p.is_demo, p.is_test) = ut
               group by h.tag order by count(*) desc limit 10) x;
      insert into private.metrics_snapshots (key, window_days, user_type, data) values ('top_hashtags', w, ut, j)
      on conflict (key, window_days, user_type) do update set data = excluded.data, refreshed_at = now();

      -- Concentration: how much of the posts and of the reactions received goes to the top 10% of creators.
      with per as (
        select t.author_id, count(*) filter (where t.parent_id is null) as posts,
               coalesce(sum(t.resonate_count + t.activate_count + t.transmit_count + t.codex_count), 0) as reacts
          from public.transmissions t join public.profiles p on p.id = t.author_id
         where t.inserted_at >= lo and t.deleted_at is null and private.user_bucket(p.is_demo, p.is_test) = ut
         group by t.author_id
      ), ranked as (
        select per.*, row_number() over (order by posts desc, author_id) as rp, row_number() over (order by reacts desc, author_id) as rr,
               count(*) over () as creators from per
      )
      select jsonb_build_object(
          'creators', coalesce(max(creators), 0), 'posts', coalesce(sum(posts), 0), 'reactions_received', coalesce(sum(reacts), 0),
          'top_n', coalesce(max(greatest(1, ceil(creators * 0.1))), 0),
          'top_post_share', case when coalesce(sum(posts), 0) > 0 then round(sum(posts) filter (where rp <= greatest(1, ceil(creators * 0.1))) / sum(posts), 4) end,
          'top_reaction_share', case when coalesce(sum(reacts), 0) > 0 then round(sum(reacts) filter (where rr <= greatest(1, ceil(creators * 0.1))) / sum(reacts), 4) end,
          'top', coalesce((select jsonb_agg(jsonb_build_object('handle', private.handle_of(r2.author_id), 'posts', r2.posts, 'reactions', r2.reacts) order by r2.rr)
                             from ranked r2 where r2.rr <= 5), '[]'::jsonb))
        into j from ranked;
      insert into private.metrics_snapshots (key, window_days, user_type, data) values ('creator_concentration', w, ut, j)
      on conflict (key, window_days, user_type) do update set data = excluded.data, refreshed_at = now();
    end loop;
  end loop;
end $$;

-- Keeps the rollup fresh without a scheduler: today and yesterday are recomputed when the newest row
-- is older than 10 minutes, missing days are filled, lists every 60 minutes. Concurrent callers skip.
-- With pg_cron this can also be scheduled: select cron.schedule('alienbook-metrics', '*/15 * * * *', 'select private.metrics_ensure(true)');
create or replace function private.metrics_ensure(_force boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare today date := (now() at time zone 'utc')::date; last_day date; last_at timestamptz; start date; snap_at timestamptz;
begin
  if not pg_try_advisory_xact_lock(hashtext('alienbook.metrics')) then return; end if;
  select max(day), max(refreshed_at) filter (where day = today) into last_day, last_at from private.metrics_daily;
  if last_day is null then
    start := greatest(coalesce((select (min(created_at) at time zone 'utc')::date from public.profiles), today), today - 400);
    perform private.metrics_refresh(start, today);
    perform private.metrics_refresh_cohorts(start);
  elsif _force or last_at is null or last_at < now() - interval '10 minutes' then
    perform private.metrics_refresh(least(last_day, today - 1), today);
    perform private.metrics_refresh_cohorts(today - 32);
  end if;
  select min(refreshed_at) into snap_at from private.metrics_snapshots;
  if _force or snap_at is null or snap_at < now() - interval '60 minutes'
     or (select count(*) from private.metrics_snapshots) < 18 then
    perform private.metrics_refresh_snapshots();
  end if;
end $$;

revoke execute on function private.user_bucket(boolean, boolean) from public, anon, authenticated;
revoke execute on function private.metrics_refresh(date, date) from public, anon, authenticated;
revoke execute on function private.metrics_refresh_cohorts(date) from public, anon, authenticated;
revoke execute on function private.metrics_retained(date, text, integer) from public, anon, authenticated;
revoke execute on function private.metrics_refresh_snapshots() from public, anon, authenticated;
revoke execute on function private.metrics_ensure(boolean) from public, anon, authenticated;

-- ───────────────────────── 3. attention rules ─────────────────────────
-- Simple, explainable rules against a trailing baseline. Each returns its current value, the baseline
-- and the threshold, so staff can see why it fired (or did not). Thresholds: app_settings anomaly.*.
-- _subjects = false strips account handles and text samples (roles without access to users/content).
create or replace function private.attention(_subjects boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  out jsonb := '[]'::jsonb; v numeric; base numeric; thr numeric; subj jsonb; n integer; last_at timestamptz;
  f numeric; mn numeric; nd integer; tf integer; tr integer;
begin
  -- 1. signup spike
  f := private.setting_num('anomaly.signup_spike_factor', 3); mn := private.setting_num('anomaly.signup_spike_min', 20);
  select count(*) filter (where p.created_at > now() - interval '24 hours'),
         round(count(*) filter (where p.created_at <= now() - interval '24 hours') / 14.0, 1)
    into v, base from public.profiles p where p.created_at > now() - interval '15 days' and not p.is_demo and not p.is_test;
  thr := greatest(mn, ceil(f * base));
  out := out || jsonb_build_object('key', 'signup_spike', 'label', 'Signup spike', 'severity', 'medium', 'firing', v >= thr,
    'value', v, 'baseline', base, 'threshold', thr, 'unit', 'signups in 24 h',
    'explain', format('Fires when real signups (not demo, not test accounts) in the last 24 h reach %s× the 14-day daily average (and at least %s).', f, mn),
    'href', '/admin/users?filter=real', 'subjects', '[]'::jsonb);

  -- 2. bursts from new accounts (attempt log, last hour)
  nd := private.setting_num('anomaly.new_account_days', 3)::integer;
  tf := private.setting_num('anomaly.new_account_follows_per_hour', 40)::integer;
  tr := private.setting_num('anomaly.new_account_reactions_per_hour', 150)::integer;
  select count(*), coalesce(jsonb_agg(jsonb_build_object('label', '@' || x.handle, 'n', x.n, 'note', x.note, 'href', '/admin/users/' || x.id) order by x.n desc), '[]'::jsonb)
    into n, subj from (
      select p.id, p.handle, greatest(count(*) filter (where e.kind = 'follows'), count(*) filter (where e.kind = 'reactions')) as n,
             format('%s follows, %s reactions in 1 h', count(*) filter (where e.kind = 'follows'), count(*) filter (where e.kind = 'reactions')) as note
        from private.rate_events e join public.profiles p on p.id = e.user_id
       where e.kind in ('follows', 'reactions') and e.at > now() - interval '1 hour'
         and p.created_at > now() - make_interval(days => nd) and not p.is_demo
       group by p.id, p.handle
      having count(*) filter (where e.kind = 'follows') >= tf or count(*) filter (where e.kind = 'reactions') >= tr
       order by 3 desc limit 10) x;
  out := out || jsonb_build_object('key', 'new_account_burst', 'label', 'Mass follows or reactions from new accounts', 'severity', 'high', 'firing', n > 0,
    'value', n, 'baseline', null, 'threshold', 1, 'unit', 'accounts in the last hour',
    'explain', format('Fires when an account younger than %s days makes %s+ follows or %s+ reactions within one hour.', nd, tf, tr),
    'href', '/admin/health#new_account_burst', 'subjects', subj);

  -- 3. accounts at their rate limit (a refused attempt is rolled back, so "at the limit" is what is measurable)
  thr := private.setting_num('anomaly.rate_limit_accounts', 5);
  select count(distinct x.id), coalesce(jsonb_agg(jsonb_build_object('label', '@' || x.handle, 'n', x.n, 'note', x.kind || ' in 1 h (limit ' || x.lim || ')', 'href', '/admin/users/' || x.id) order by x.n desc) filter (where x.rn <= 10), '[]'::jsonb)
    into n, subj from (
      select p.id, p.handle, e.kind, count(*) as n, private.setting_int('limits.' || e.kind || '_per_hour', 1000000) as lim,
             row_number() over (order by count(*) desc) as rn
        from private.rate_events e join public.profiles p on p.id = e.user_id
       where e.kind in ('posts', 'replies', 'reactions', 'follows', 'messages') and e.at > now() - interval '1 hour'
       group by p.id, p.handle, e.kind
      having count(*) >= 0.9 * private.setting_int('limits.' || e.kind || '_per_hour', 1000000)) x;
  out := out || jsonb_build_object('key', 'rate_limit_pressure', 'label', 'Accounts hitting rate limits', 'severity', 'medium', 'firing', n >= thr,
    'value', n, 'baseline', null, 'threshold', thr, 'unit', 'accounts in the last hour',
    'explain', format('Fires when %s or more accounts used at least 90%% of an hourly limit (posts, replies, reactions, follows, messages) in the last hour.', thr),
    'href', '/admin/health#rate_limit_pressure', 'subjects', subj);

  -- 4. report surge on one being
  thr := private.setting_num('anomaly.report_surge_reports', 3);
  select count(*), coalesce(jsonb_agg(jsonb_build_object('label', '@' || x.handle, 'n', x.n, 'note', x.reporters || ' reporters in 24 h', 'href', '/admin/users/' || x.id) order by x.n desc), '[]'::jsonb)
    into n, subj from (
      select p.id, p.handle, count(*) as n, count(distinct r.reporter_id) as reporters
        from public.reports r join public.profiles p on p.id = r.target_owner_id
       where r.created_at > now() - interval '24 hours'
       group by p.id, p.handle having count(*) >= thr order by count(*) desc limit 10) x;
  out := out || jsonb_build_object('key', 'report_surge', 'label', 'Report surge on one being', 'severity', 'high', 'firing', n > 0,
    'value', n, 'baseline', null, 'threshold', 1, 'unit', 'beings in 24 h',
    'explain', format('Fires when one being (their profile or content) receives %s or more reports within 24 h.', thr),
    'href', '/admin/reports', 'subjects', subj);

  -- 5. repeated identical links or text
  thr := private.setting_num('anomaly.duplicate_posts', 5);
  select count(*), coalesce(jsonb_agg(jsonb_build_object('label', x.sample, 'n', x.n, 'note', x.kind || ' · ' || x.authors || case when x.authors = 1 then ' author' else ' authors' end,
           'href', '/admin/content?q=' || replace(replace(left(x.sample, 60), '%', '%25'), '&', '%26')) order by x.n desc), '[]'::jsonb)
    into n, subj from (
      (select 'same link' as kind, t.link_url as sample, count(*) as n, count(distinct t.author_id) as authors
         from public.transmissions t join public.profiles p on p.id = t.author_id
        where t.inserted_at > now() - interval '24 hours' and t.link_url is not null and t.deleted_at is null and not p.is_demo
        group by t.link_url having count(*) >= thr order by count(*) desc limit 5)
      union all
      (select 'same text', left(min(t.content), 80), count(*), count(distinct t.author_id)
         from public.transmissions t join public.profiles p on p.id = t.author_id
        where t.inserted_at > now() - interval '24 hours' and char_length(t.content) >= 20 and t.deleted_at is null and not p.is_demo
        group by md5(lower(btrim(t.content))) having count(*) >= thr order by count(*) desc limit 5)) x;
  out := out || jsonb_build_object('key', 'duplicate_content', 'label', 'Repeated identical links or text', 'severity', 'medium', 'firing', n > 0,
    'value', n, 'baseline', null, 'threshold', 1, 'unit', 'repeated items in 24 h',
    'explain', format('Fires when the same link, or the same text of 20+ characters, is posted %s or more times within 24 h (demo profiles excluded).', thr),
    'href', '/admin/content', 'subjects', subj);

  -- 6. demo automation stopped
  thr := private.setting_num('anomaly.automation_max_gap_hours', 36);
  select count(*) into n from public.profiles where is_demo;
  select max(t.inserted_at) into last_at from public.transmissions t join public.profiles p on p.id = t.author_id
   where p.is_demo and t.inserted_at > now() - interval '30 days';
  v := case when last_at is null then null else round(extract(epoch from (now() - last_at)) / 3600.0, 1) end;
  out := out || jsonb_build_object('key', 'automation_stalled', 'label', 'Demo automation has not run', 'severity', 'medium',
    'firing', n > 0 and (v is null or v > thr),
    'value', v, 'baseline', null, 'threshold', thr, 'unit', 'hours since the last demo row',
    'explain', format('Fires when demo profiles exist and none of them wrote a transmission for more than %s hours%s.', thr,
                      case when n > 0 and v is null then ' (nothing in the last 30 days)' else '' end),
    'href', '/admin/automation', 'subjects', '[]'::jsonb);

  -- 7. client error spike
  f := private.setting_num('anomaly.error_spike_factor', 3); mn := private.setting_num('anomaly.error_spike_min', 10);
  select count(*) filter (where e.created_at > now() - interval '1 hour'),
         round(count(*) filter (where e.created_at <= now() - interval '1 hour') / 168.0, 2)
    into v, base from public.client_events e where e.kind = 'error' and e.created_at > now() - interval '7 days 1 hour';
  thr := greatest(mn, ceil(f * base));
  out := out || jsonb_build_object('key', 'client_error_spike', 'label', 'Client error spike', 'severity', 'high', 'firing', v >= thr,
    'value', v, 'baseline', base, 'threshold', thr, 'unit', 'errors in the last hour',
    'explain', format('Fires when client errors in the last hour reach %s× the 7-day hourly average (and at least %s).', f, mn),
    'href', '/admin/health#errors', 'subjects', '[]'::jsonb);

  -- 8. message-request spam (counts conversations started; message content is never read)
  thr := private.setting_num('anomaly.dm_requests_per_day', 15);
  select count(*), coalesce(jsonb_agg(jsonb_build_object('label', '@' || x.handle, 'n', x.n, 'note', 'new conversations in 24 h', 'href', '/admin/users/' || x.id) order by x.n desc), '[]'::jsonb)
    into n, subj from (
      select p.id, p.handle, count(*) as n
        from private.rate_events e join public.profiles p on p.id = e.user_id
       where e.kind = 'conversations' and e.at > now() - interval '24 hours' and not p.is_demo
       group by p.id, p.handle having count(*) >= thr order by count(*) desc limit 10) x;
  out := out || jsonb_build_object('key', 'dm_request_spam', 'label', 'Possible message-request spam', 'severity', 'medium', 'firing', n > 0,
    'value', n, 'baseline', null, 'threshold', 1, 'unit', 'accounts in 24 h',
    'explain', format('Fires when one being starts %s or more new conversations within 24 h. Only the count is used; staff cannot read messages.', thr),
    'href', '/admin/health#dm_request_spam', 'subjects', subj);

  if not _subjects then
    select jsonb_agg(x.j || jsonb_build_object('subjects', '[]'::jsonb, 'subjects_hidden', jsonb_array_length(x.j -> 'subjects') > 0) order by x.o)
      into out from jsonb_array_elements(out) with ordinality x(j, o);
  end if;
  return out;
end $$;
revoke execute on function private.attention(boolean) from public, anon, authenticated;

create or replace function public.admin_attention() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support','analyst']);
begin
  return jsonb_build_object('generated_at', now(),
    'rules', private.attention(private.has_role(v, array['super_admin','admin','moderator','support'])));
end $$;

-- ───────────────────────── 4. overview ─────────────────────────
create or replace function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support','analyst']);
  today date := (now() at time zone 'utc')::date; track date; people jsonb; safety jsonb; auto jsonb; errs jsonb; series jsonb; att jsonb; week jsonb;
  last_at timestamptz; demo_n integer; gap numeric; maxgap numeric := private.setting_num('anomaly.automation_max_gap_hours', 36);
begin
  perform private.metrics_ensure(false);
  select min(day) into track from public.user_activity_days;

  select jsonb_build_object(
      'real_users', count(*) filter (where not is_demo and not is_test),
      'demo_profiles', count(*) filter (where is_demo),
      'test_accounts', count(*) filter (where is_test and not is_demo))
    into people from public.profiles;

  -- last 7 days (incl. today) against the 7 days before, real users only, from the rollup
  select jsonb_build_object(
      'dau_today', max(m.dau) filter (where m.day = today),
      'dau_yesterday', max(m.dau) filter (where m.day = today - 1),
      'wau', max(m.wau) filter (where m.day = today),
      'mau', max(m.mau) filter (where m.day = today),
      'mau_partial', track is null or track > today - 29,
      'signups_today', coalesce(max(m.signups) filter (where m.day = today), 0),
      'signups_7d', coalesce(sum(m.signups) filter (where m.day > today - 7), 0),
      'signups_prev_7d', coalesce(sum(m.signups) filter (where m.day <= today - 7), 0),
      'posts_7d', coalesce(sum(m.posts) filter (where m.day > today - 7), 0),
      'posts_prev_7d', coalesce(sum(m.posts) filter (where m.day <= today - 7), 0),
      'replies_7d', coalesce(sum(m.replies) filter (where m.day > today - 7), 0),
      'replies_prev_7d', coalesce(sum(m.replies) filter (where m.day <= today - 7), 0),
      'active_days_7d', coalesce(sum(m.dau) filter (where m.day > today - 7), 0),
      'interactor_days_7d', coalesce(sum(m.interactors) filter (where m.day > today - 7 and m.dau is not null), 0),
      'tracked_days_7d', count(*) filter (where m.day > today - 7 and m.dau is not null))
    into week from private.metrics_daily m where m.user_type = 'real' and m.day > today - 14;

  select jsonb_build_object(
      'open', count(*) filter (where r.status = 'open'), 'reviewing', count(*) filter (where r.status = 'reviewing'),
      'p1', count(*) filter (where r.priority = 1), 'oldest_open_at', min(r.created_at))
    into safety from public.reports r where r.status in ('open', 'reviewing');
  safety := safety || jsonb_build_object(
      'appeals_open', (select count(*) from public.moderation_appeals a where a.status = 'open'),
      'suspended', (select count(*) from public.profiles p where p.account_status = 'suspended' and (p.suspended_until is null or p.suspended_until > now())),
      'banned', (select count(*) from public.profiles p where p.account_status = 'banned'),
      'reduced_reach', (select count(*) from public.author_signals s where s.reach_multiplier < 1 and (s.reach_expires_at is null or s.reach_expires_at > now())));

  select count(*) into demo_n from public.profiles where is_demo;
  select max(t.inserted_at) into last_at from public.transmissions t join public.profiles p on p.id = t.author_id
   where p.is_demo and t.inserted_at > now() - interval '30 days';
  gap := case when last_at is null then null else round(extract(epoch from (now() - last_at)) / 3600.0, 1) end;
  auto := jsonb_build_object('demo_profiles', demo_n, 'last_event_at', last_at, 'gap_hours', gap, 'max_gap_hours', maxgap,
                             'ok', demo_n = 0 or (gap is not null and gap <= maxgap));

  select jsonb_build_object(
      'tracking_started', (select min(created_at) from public.client_events),
      'errors_24h', count(*) filter (where e.created_at > now() - interval '24 hours'),
      'users_24h', count(distinct e.user_id) filter (where e.created_at > now() - interval '24 hours'),
      'prev_daily_avg', round(count(*) filter (where e.created_at <= now() - interval '24 hours') / 7.0, 1))
    into errs from public.client_events e where e.kind = 'error' and e.created_at > now() - interval '8 days';

  select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'dau', m.dau, 'signups', coalesce(m.signups, 0), 'posts', coalesce(m.posts, 0),
           'replies', coalesce(m.replies, 0), 'errors', coalesce(ce.n, 0)) order by g.day), '[]'::jsonb)
    into series
    from generate_series(today - 29, today, interval '1 day') g(day)
    left join private.metrics_daily m on m.day = g.day::date and m.user_type = 'real'
    left join (select (e.created_at at time zone 'utc')::date as day, count(*) as n from public.client_events e
                where e.kind = 'error' and e.created_at >= ((today - 29)::timestamp at time zone 'utc') group by 1) ce on ce.day = g.day::date;

  select coalesce(jsonb_agg(x.j order by x.o), '[]'::jsonb) into att
    from jsonb_array_elements(private.attention(private.has_role(v, array['super_admin','admin','moderator','support']))) with ordinality x(j, o)
   where (x.j ->> 'firing')::boolean;

  return jsonb_build_object('generated_at', now(), 'today', today, 'activity_tracking_started', track,
    'population', people, 'week', week, 'safety', safety, 'automation', auto, 'errors', errs, 'series', series, 'attention', att);
end $$;

-- ───────────────────────── 5. growth & engagement ─────────────────────────
create or replace function public.admin_growth(_days integer default 30, _user_type text default 'real') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','analyst']);
  today date := (now() at time zone 'utc')::date; n integer := least(greatest(coalesce(_days, 30), 7), 365);
  ut text := coalesce(_user_type, 'real'); w integer; track date; series jsonb; cohorts jsonb;
begin
  if ut not in ('real', 'test', 'demo') then raise exception 'unknown user type' using errcode = '22023'; end if;
  perform private.metrics_ensure(false);
  w := case when n >= 30 then 30 else 7 end;
  select min(day) into track from public.user_activity_days;

  select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'signups', coalesce(m.signups, 0), 'activated', m.activated,
           'dau', m.dau, 'wau', m.wau, 'mau', m.mau, 'posts', coalesce(m.posts, 0), 'replies', coalesce(m.replies, 0),
           'reactions', coalesce(m.reactions, 0), 'follows', coalesce(m.follows, 0), 'creators', coalesce(m.creators, 0),
           'interactors', coalesce(m.interactors, 0)) order by g.day), '[]'::jsonb)
    into series
    from generate_series(today - (n - 1), today, interval '1 day') g(day)
    left join private.metrics_daily m on m.day = g.day::date and m.user_type = ut;

  -- weekly signup cohorts (weeks start Monday, UTC), last 12 weeks; a cohort day counts towards Dn only once day +n is over
  select coalesce(jsonb_agg(jsonb_build_object('week', x.wk, 'signups', x.signups,
           'activated', x.activated, 'activation_base', x.act_base,
           'd1', x.d1, 'd1_base', x.d1_base, 'd7', x.d7, 'd7_base', x.d7_base, 'd30', x.d30, 'd30_base', x.d30_base) order by x.wk desc), '[]'::jsonb)
    into cohorts from (
      select date_trunc('week', m.day::timestamp)::date as wk, sum(m.signups) as signups,
             coalesce(sum(m.activated) filter (where m.day < today - 1), 0) as activated, coalesce(sum(m.signups) filter (where m.day < today - 1 and m.activated is not null), 0) as act_base,
             coalesce(sum(m.ret_d1), 0) as d1, coalesce(sum(m.signups) filter (where m.ret_d1 is not null), 0) as d1_base,
             coalesce(sum(m.ret_d7), 0) as d7, coalesce(sum(m.signups) filter (where m.ret_d7 is not null), 0) as d7_base,
             coalesce(sum(m.ret_d30), 0) as d30, coalesce(sum(m.signups) filter (where m.ret_d30 is not null), 0) as d30_base
        from private.metrics_daily m
       where m.user_type = ut and ut <> 'demo' and m.day >= date_trunc('week', (today - 77)::timestamp)::date
       group by 1 having sum(m.signups) > 0) x;

  return jsonb_build_object(
    'range', jsonb_build_object('from', today - (n - 1), 'to', today, 'days', n, 'user_type', ut, 'list_window_days', w),
    'activity_tracking_started', track, 'tracked', ut <> 'demo',
    'refreshed_at', (select max(refreshed_at) from private.metrics_daily),
    'series', series, 'cohorts', cohorts,
    'top_communities', coalesce((select s.data from private.metrics_snapshots s where s.key = 'top_communities' and s.window_days = w and s.user_type = ut), '[]'::jsonb),
    'top_hashtags', coalesce((select s.data from private.metrics_snapshots s where s.key = 'top_hashtags' and s.window_days = w and s.user_type = ut), '[]'::jsonb),
    'concentration', (select s.data from private.metrics_snapshots s where s.key = 'creator_concentration' and s.window_days = w and s.user_type = ut));
end $$;

-- ───────────────────────── 6. faults: client errors and web vitals ─────────────────────────
create or replace function public.admin_health(_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support','analyst']);
  n integer := least(greatest(coalesce(_days, 7), 1), 90); lo timestamptz; today date := (now() at time zone 'utc')::date;
  errors jsonb; vitals jsonb; totals jsonb; series jsonb;
begin
  lo := (today - (n - 1))::timestamp at time zone 'utc';
  select jsonb_build_object('tracking_started', (select min(created_at) from public.client_events),
           'errors', count(*) filter (where e.kind = 'error'), 'error_users', count(distinct e.user_id) filter (where e.kind = 'error'),
           'upload_failed', count(*) filter (where e.kind = 'upload_failed'), 'realtime', count(*) filter (where e.kind = 'realtime'),
           'web_vitals', count(*) filter (where e.kind = 'web_vital'))
    into totals from public.client_events e where e.created_at >= lo;
  select coalesce(jsonb_agg(x.j order by x.n desc), '[]'::jsonb) into errors from (
    select count(*) as n, jsonb_build_object('name', e.name, 'count', count(*), 'users', count(distinct e.user_id), 'last_seen', max(e.created_at),
             'paths', to_jsonb((array_agg(distinct e.path) filter (where coalesce(e.path, '') <> ''))[1:3])) as j
      from public.client_events e where e.kind = 'error' and e.created_at >= lo
     group by e.name order by count(*) desc limit 20) x;
  select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'p75', round(s.p75::numeric, 3), 'n', s.n) order by s.name), '[]'::jsonb) into vitals from (
    select e.name, percentile_cont(0.75) within group (order by e.value) as p75, count(*) as n
      from public.client_events e where e.kind = 'web_vital' and e.value is not null and e.created_at >= lo group by e.name) s;
  select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date, 'n', coalesce(c.n, 0)) order by g.day), '[]'::jsonb) into series
    from generate_series(today - (n - 1), today, interval '1 day') g(day)
    left join (select (e.created_at at time zone 'utc')::date as day, count(*) as n from public.client_events e
                where e.kind = 'error' and e.created_at >= lo group by 1) c on c.day = g.day::date;
  return jsonb_build_object('days', n, 'generated_at', now(), 'totals', totals, 'errors', errors, 'vitals', vitals, 'error_series', series);
end $$;

-- ───────────────────────── 7. restrictions: suspended, banned, reduced reach ─────────────────────────
create or replace function public.admin_list_restrictions(_kind text default 'all', _id uuid default null, _offset integer default 0, _limit integer default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v uuid := private.admin_require(array['super_admin','admin','moderator','support']);
  k text := coalesce(_kind, 'all'); lim integer := least(greatest(coalesce(_limit, 50), 1), 100); off integer := greatest(coalesce(_offset, 0), 0);
  items jsonb; n integer; counts jsonb;
begin
  if k not in ('all', 'suspended', 'banned', 'reach') then raise exception 'unknown restriction kind' using errcode = '22023'; end if;
  with acc as (
    select p.id, p.account_status as kind, p.status_reason as reason, p.suspended_until as expires_at, null::real as multiplier, a.actor_id, a.created_at as set_at
      from public.profiles p
      left join lateral (select m.actor_id, m.created_at from public.moderation_actions m
                          where m.target_type = 'profile' and m.target_id = p.id::text and m.action in ('suspend', 'ban')
                          order by m.created_at desc limit 1) a on true
     where p.account_status in ('suspended', 'banned') and (p.account_status = 'banned' or p.suspended_until is null or p.suspended_until > now())
       and (_id is null or p.id = _id)
  ), reach as (
    select s.author_id as id, 'reach'::text as kind, s.reach_reason as reason, s.reach_expires_at as expires_at, s.reach_multiplier as multiplier,
           s.reach_set_by as actor_id, s.reach_set_at as set_at
      from public.author_signals s
     where s.reach_multiplier < 1 and (s.reach_expires_at is null or s.reach_expires_at > now()) and (_id is null or s.author_id = _id)
  ), allr as (select * from acc union all select * from reach),
  page as (select * from allr r where k = 'all' or r.kind = k order by r.set_at desc nulls last, r.id offset off limit lim)
  select (select jsonb_agg(jsonb_build_object('kind', r.kind, 'being', private.admin_profile_mini(r.id), 'reason', r.reason, 'expires_at', r.expires_at,
                   'multiplier', r.multiplier, 'set_by', private.handle_of(r.actor_id), 'set_at', r.set_at) order by r.set_at desc nulls last, r.id) from page r),
         (select count(*) from page),
         (select jsonb_build_object('all', count(*), 'suspended', count(*) filter (where kind = 'suspended'), 'banned', count(*) filter (where kind = 'banned'),
                                    'reach', count(*) filter (where kind = 'reach')) from allr)
    into items, n, counts;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts, 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

-- ───────────────────────── 8. staff, authenticators ─────────────────────────
create or replace function public.admin_list_staff() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin']);
begin
  return jsonb_build_object(
    'mfa_required', private.setting_bool('security.require_staff_mfa', true),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('being', private.admin_profile_mini(s.id), 'roles', to_jsonb(private.staff_roles(s.id)),
               'legacy_admin', coalesce((select p.is_admin from public.profiles p where p.id = s.id), false),
               'last_sign_in_at', (select u.last_sign_in_at from auth.users u where u.id = s.id),
               'factors_verified', f.verified, 'factors_pending', f.pending, 'factors_ok', private.staff_factors_ok(s.id),
               'pending_since', f.pending_since, 'is_self', s.id = v)
             order by array_position(array['super_admin','admin','moderator','support','analyst'], (private.staff_roles(s.id))[1]), private.handle_of(s.id))
        from (select r.user_id as id from public.user_roles r where r.role::text in ('super_admin','admin','moderator','support','analyst')
              union select p.id from public.profiles p where p.is_admin) s
        cross join lateral (
          select count(*) filter (where mf.status = 'verified') as verified,
                 count(*) filter (where mf.status = 'verified' and not exists (select 1 from private.staff_factor_approvals a where a.factor_id = mf.id)) as pending,
                 min(mf.created_at) filter (where mf.status = 'verified' and not exists (select 1 from private.staff_factor_approvals a where a.factor_id = mf.id)) as pending_since
            from auth.mfa_factors mf where mf.user_id = s.id) f
       where exists (select 1 from public.profiles p where p.id = s.id)), '[]'::jsonb));
end $$;

-- ───────────────────────── 9. audit export (super_admin, audited) ─────────────────────────
create or replace function public.admin_export_audit(_action text default null, _actor text default null, _target_id text default null,
  _from timestamptz default null, _to timestamptz default null, _limit integer default 5000) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin']); aid uuid; act text := nullif(btrim(coalesce(_action, '')), '');
        lim integer := least(greatest(coalesce(_limit, 5000), 1), 10000); rows jsonb; n integer;
begin
  if nullif(btrim(coalesce(_actor, ''), '@ '), '') is not null then
    select id into aid from public.profiles where lower(handle) = lower(btrim(_actor, '@ '));
    if aid is null then raise exception 'no being with that handle' using errcode = 'P0002'; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'created_at', a.created_at, 'action', a.action, 'result', a.result,
           'actor', coalesce(private.handle_of(a.actor_id), a.details ->> 'actor_handle'), 'actor_roles', array_to_string(a.actor_roles, ' '),
           'target_type', a.target_type, 'target_id', a.target_id, 'details', a.details - 'actor_handle') order by a.id desc), '[]'::jsonb), count(*)
    into rows, n from (
      select * from public.admin_audit_log x
       where (act is null or x.action = act) and (aid is null or x.actor_id = aid)
         and (nullif(_target_id, '') is null or x.target_id = _target_id)
         and (_from is null or x.created_at >= _from) and (_to is null or x.created_at < _to)
       order by x.id desc limit lim) a;
  perform private.admin_audit('audit_export', 'system', 'admin_audit_log', jsonb_build_object('rows', n, 'limit', lim,
    'filters', jsonb_strip_nulls(jsonb_build_object('action', act, 'actor', nullif(btrim(coalesce(_actor, ''), '@ '), ''), 'target_id', nullif(_target_id, ''), 'from', _from, 'to', _to))));
  return jsonb_build_object('rows', rows, 'count', n, 'truncated', n = lim);
end $$;

-- ───────────────────────── 10. global jump ─────────────────────────
create or replace function public.admin_lookup(_q text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); q text := btrim(coalesce(_q, ''), E'@ \t'); u uuid; h text;
begin
  if q = '' then return jsonb_build_object('kind', 'none'); end if;
  u := private.try_uuid(q);
  if u is not null then
    select handle into h from public.profiles where id = u;
    if h is not null then return jsonb_build_object('kind', 'user', 'id', u, 'handle', h); end if;
    if exists (select 1 from public.transmissions where id = u) then return jsonb_build_object('kind', 'post', 'id', u); end if;
    return jsonb_build_object('kind', 'none');
  end if;
  select id, handle into u, h from public.profiles where lower(handle) = lower(q);
  if u is not null then return jsonb_build_object('kind', 'user', 'id', u, 'handle', h); end if;
  return jsonb_build_object('kind', 'none');
end $$;

-- ───────────────────────── 11. session: permissions for the new areas ─────────────────────────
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
      'delete_users', 'super_admin' = any(roles),
      -- admin v2
      'health', true,
      'growth', roles && array['super_admin','admin','analyst'],
      'restrictions', roles && array['super_admin','admin','moderator','support'],
      'reach', roles && array['super_admin','admin','moderator'],
      'staff', roles && array['super_admin','admin'],
      'audit_export', 'super_admin' = any(roles),
      'ranking', roles && array['super_admin','admin','analyst'],
      'ranking_edit', roles && array['super_admin','admin'],
      'support', roles && array['super_admin','admin','support'],          -- = the Support desk RPCs
      'ads', roles && array['super_admin','admin','moderator'],            -- moderator: campaign review
      'revenue', roles && array['super_admin','admin','analyst']));
end $$;

-- ───────────────────────── 12. appeals: reduced reach is appealable too ─────────────────────────
-- The reach notice tells the being they can appeal (a 'profile' appeal). The queue now shows the
-- restriction in force, and overturning lifts a reach limit as well as a suspension/ban.
create or replace function public.admin_list_appeals(_status text default 'open', _offset integer default 0, _limit integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
                        from public.moderation_actions m where m.id = a.action_id),
           'reach', case when a.target_type = 'profile' then
                      (select jsonb_build_object('multiplier', s.reach_multiplier, 'reason', s.reach_reason, 'set_by', private.handle_of(s.reach_set_by),
                                                 'set_at', s.reach_set_at, 'expires_at', s.reach_expires_at)
                         from public.author_signals s
                        where s.author_id = private.try_uuid(a.target_id) and s.reach_multiplier < 1 and (s.reach_expires_at is null or s.reach_expires_at > now())) end)), count(*)
    into items, n from page a;
  select jsonb_build_object('open', count(*) filter (where status = 'open'), 'upheld', count(*) filter (where status = 'upheld'),
                            'overturned', count(*) filter (where status = 'overturned')) into counts from public.moderation_appeals;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts, 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.admin_decide_appeal(_id uuid, _decision text, _note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); a public.moderation_appeals; note text; aid uuid; tgt uuid; st text; reach_lifted boolean := false;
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
      select account_status into st from public.profiles where id = tgt;
      if st = 'banned' then perform private.admin_require(array['super_admin','admin']); end if;
      if st in ('suspended', 'banned') then
        aid := private.admin_apply_account(tgt, 'active', null, coalesce(note, 'Appeal overturned'), null, false);
      end if;
      update public.author_signals set reach_multiplier = 1, reach_reason = null, reach_set_by = v, reach_set_at = now(), reach_expires_at = null
       where author_id = tgt and reach_multiplier < 1;
      reach_lifted := found;
      if reach_lifted then
        perform private.admin_audit('reach_restore', 'profile', tgt::text, jsonb_build_object('handle', private.handle_of(tgt), 'appeal_id', a.id));
      end if;
    end if;
  end if;
  update public.moderation_appeals set status = _decision, decided_by = v, decided_at = now(), decision_note = note where id = _id;
  perform private.notify(a.user_id, null, 'system', 'appeal', a.id, jsonb_build_object('event', 'appeal_' || _decision, 'appeal_id', a.id,
    'text', case when _decision = 'overturned' then 'reviewed your appeal and reversed the decision.' else 'reviewed your appeal and kept the decision in place.' end
            || coalesce(' Note: ' || note, '')), 'appeal:' || a.id);
  perform private.admin_audit('appeal_' || _decision, 'appeal', _id::text, jsonb_build_object('note', note, 'target_type', a.target_type,
    'target_id', a.target_id, 'user', private.handle_of(a.user_id), 'moderation_action_id', aid, 'reach_lifted', reach_lifted));
  return jsonb_build_object('ok', true, 'status', _decision, 'moderation_action_id', aid, 'reach_lifted', reach_lifted);
end $$;

-- ───────────────────────── 13. grants and comments ─────────────────────────
do $$
declare f record;
begin
  for f in select * from (values
      ('admin_attention()',                          'admin-console: anomaly rules with value, baseline and threshold (all staff; subjects only for roles with user access)'),
      ('admin_overview()',                           'admin-console: daily overview numbers and 30-day series from the rollup (all staff)'),
      ('admin_growth(integer, text)',                'admin-console: growth, retention cohorts and engagement from the rollup (super_admin, admin, analyst)'),
      ('admin_health(integer)',                      'admin-console: client errors and web vitals (all staff)'),
      ('admin_list_restrictions(text, uuid, integer, integer)', 'admin-console: suspended, banned and reduced-reach beings (super_admin, admin, moderator, support)'),
      ('admin_list_staff()',                         'admin-console: staff members, roles and authenticator state (super_admin, admin)'),
      ('admin_export_audit(text, text, text, timestamptz, timestamptz, integer)', 'admin-console: export audit rows for CSV (super_admin; the export itself is audited)'),
      ('admin_lookup(text)',                         'admin-console: resolve a handle, being id or transmission id for the global jump')
    ) x(sig, cmt) loop
    execute format('revoke execute on function public.%s from public, anon', f.sig);
    execute format('grant execute on function public.%s to authenticated', f.sig);
    execute format('comment on function public.%s is %L', f.sig, f.cmt);
  end loop;
end $$;
