-- Alienbook extras — Games, Missions fix, Invites, Membership waitlist, Creator analytics, Soul Match, Ads hardening
-- Local stack only (never applied to production by agents). Additive and idempotent where possible.
--  * Games: a server-side catalogue (game_catalog) with per-game score bounds. Scores are written ONLY by
--    submit_game_score() (validated game, bounded score, 30/hour rate limit); direct inserts are revoked.
--    Leaderboards exclude demo and inactive beings. Game scores never credit Starseeds or karma.
--  * Missions: claim_mission() upserts user_missions so daily/weekly missions can be claimed again next period
--    (the previous plain insert hit the (user_id, mission_id) unique key after the first period).
--  * Invites: ensure_invite_code() creates the caller's unique code; my_referrals() counts beings whose
--    profiles.referred_by is the caller (set by the signup trigger, never by the client).
--  * Membership: payments are not integrated. membership_waitlist only records interest (own rows only).
--  * Creator analytics: creator_analytics() aggregates the caller's own transmissions (views from post_views,
--    reactions by type from real reaction rows, replies, follower growth from follows.created_at).
--  * Soul Match: opt-in dating_profiles (18+ attestation required), dating_likes (match = mutual like),
--    dating_passes. Strict RLS: only visible, active, non-demo, non-blocked opted-in beings are readable.
--    No simulated population, no fake online state, no verification flag.
--  * Ads: features.ads is off and there is no billing. serve_ads()/record_ad_*() do nothing while the flag is
--    off; owners can no longer set status, balance or review decisions from the client; creatives/targeting
--    can only attach to the owner's own campaigns; edits after approval send the campaign back to review.
-- Rollback: supabase/rollback/20261129000750_extras.down.sql

-- ═════════════════════════════════════ Games ═════════════════════════════════════
create table if not exists public.game_catalog (
  key text primary key check (key ~ '^[a-z0-9_]{2,32}$'),
  name text not null check (char_length(name) between 1 and 60),
  max_score integer not null check (max_score between 1 and 10000000),
  min_score integer not null default 1 check (min_score >= 0),
  lower_is_better boolean not null default false,
  active boolean not null default true
);
alter table public.game_catalog enable row level security;
drop policy if exists "game_catalog: public read" on public.game_catalog;
create policy "game_catalog: public read" on public.game_catalog for select to anon, authenticated using (true);
revoke all on public.game_catalog from anon, authenticated;
grant select on public.game_catalog to anon, authenticated;

-- Bounds are generous ceilings for an honest run, not targets. Lineage Match stores MOVES (fewer is better).
insert into public.game_catalog (key, name, max_score, min_score, lower_is_better, active) values
  -- legacy keys from the original game_scores check constraint (kept so historical rows stay valid)
  ('n2048', '2048 (legacy)', 4000000, 1, false, false), ('blocks', 'Blocks (legacy)', 1000000, 1, false, false),
  ('flappy', 'Flappy (legacy)', 10000, 1, false, false), ('match3', 'Match 3 (legacy)', 1000000, 1, false, false),
  ('meteor', 'Meteor (legacy)', 100000, 1, false, false), ('memory', 'Memory (legacy)', 10000, 1, false, false),
  ('stacker', 'Stacker (legacy)', 10000, 1, false, false), ('reaction', 'Reaction (legacy)', 10000, 1, false, false),
  -- built-in games (Alienbook v2 /games catalog)
  ('match', 'Lineage Match', 500, 8, true, true), ('trivia', 'Lineage Trivia', 8, 1, false, true),
  ('snake', 'Serpent Grid', 4000, 1, false, true), ('breaker', 'Orbit Breaker', 200000, 1, false, true),
  ('runner', 'Void Runner', 100000, 1, false, true), ('echo', 'Echo Sequence', 200, 1, false, true),
  ('signal', 'Signal Pulse', 30, 1, false, true),
  -- ab-arcade.js
  ('dodge_meteor', 'Meteor Storm', 100000, 1, false, true), ('dodge_laser', 'Laser Rain', 100000, 1, false, true),
  ('dodge_swarm', 'Hive Swarm', 100000, 1, false, true), ('dodge_spike', 'Crystal Fall', 100000, 1, false, true),
  ('catch_stardust', 'Stardust Catcher', 10000, 1, false, true), ('catch_crystal', 'Crystal Harvest', 10000, 1, false, true),
  ('catch_orb', 'Orb Collector', 10000, 1, false, true), ('catch_heart', 'Heart Rain', 10000, 1, false, true),
  ('flap_drift', 'Drift Ship', 10000, 1, false, true), ('flap_pulse', 'Pulse Glide', 10000, 1, false, true),
  ('flap_dart', 'Light Dart', 10000, 1, false, true), ('stack_light', 'Tower of Light', 10000, 1, false, true),
  ('stack_sacred', 'Sacred Stack', 10000, 1, false, true), ('whack_orb', 'Orb Pop', 10000, 1, false, true),
  ('whack_fly', 'Firefly Tap', 10000, 1, false, true), ('whack_eye', 'Third Eye', 10000, 1, false, true),
  ('whack_bubble', 'Bubble Burst', 10000, 1, false, true), ('shoot_defender', 'Star Defender', 10000, 1, false, true),
  ('shoot_nova', 'Nova Blaster', 10000, 1, false, true), ('shoot_orbital', 'Orbital Guard', 10000, 1, false, true),
  ('shoot_comet', 'Comet Hunter', 10000, 1, false, true), ('hop_light', 'Light Hopper', 200000, 1, false, true),
  ('hop_flip', 'Gravity Flip', 200000, 1, false, true), ('hop_neon', 'Neon Dash', 200000, 1, false, true),
  ('merge', 'Frequency Merge', 4000000, 1, false, true), ('lanes_beats', 'Frequency Beats', 1000000, 1, false, true),
  ('lanes_bowl', 'Singing Bowls', 1000000, 1, false, true), ('lanes_pulse', 'Heartbeat', 1000000, 1, false, true),
  ('pong_cosmic', 'Cosmic Pong', 100000, 1, false, true), ('pong_twin', 'Twin Rally', 100000, 1, false, true),
  ('stroop', 'Color Clash', 2000, 1, false, true), ('nback', 'Recall One', 10000, 1, false, true),
  ('odd_hue', 'Spot the Shift', 1000, 1, false, true), ('odd_shape', 'Odd Glyph', 1000, 1, false, true),
  ('odd_fine', 'Fine Eye', 1000, 1, false, true), ('math_surge', 'Number Surge', 10000, 1, false, true),
  ('math_mind', 'Mind Math', 10000, 1, false, true), ('orbit_pins', 'Orbit Pins', 1000, 1, false, true),
  ('orbit_core', 'Core Lock', 1000, 1, false, true), ('recall_grid', 'Grid Recall', 1000, 1, false, true),
  ('recall_stars', 'Constellation Recall', 1000, 1, false, true), ('recall_mirror', 'Mirror Recall', 1000, 1, false, true),
  ('chase_orb', 'Orb Chaser', 10000, 1, false, true), ('chase_void', 'Void Feast', 10000, 1, false, true),
  -- ab-brain.js
  ('dualnback', 'Dual N-Back', 10000, 1, false, true), ('nback2', 'Deep N-Back', 10000, 1, false, true),
  ('sequence', 'Sequence Sage', 1000, 1, false, true), ('pulse', 'Pulse Lock', 10000, 1, false, true),
  ('gonogo', 'Star or Void', 10000, 1, false, true), ('span', 'Digit Span', 1000, 1, false, true),
  ('span_rev', 'Reverse Span', 1000, 1, false, true), ('rotate', 'Mind Rotation', 1000, 1, false, true)
on conflict (key) do update set name = excluded.name, max_score = excluded.max_score, min_score = excluded.min_score,
  lower_is_better = excluded.lower_is_better, active = excluded.active;

-- game_scores.game now references the catalogue instead of a hard-coded list (every legacy key is in it).
alter table public.game_scores drop constraint if exists game_scores_game_check;
do $$ begin
  alter table public.game_scores add constraint game_scores_game_fkey foreign key (game) references public.game_catalog(key) not valid;
exception when duplicate_object then null; end $$;
create index if not exists idx_game_scores_user_created on public.game_scores (user_id, created_at desc);
create index if not exists idx_game_scores_game_user on public.game_scores (game, user_id, score);

-- Scores are client-reported, so they are never written directly: only submit_game_score() may insert.
drop policy if exists "game_scores: self insert" on public.game_scores;
revoke insert (game, user_id, score) on public.game_scores from authenticated;
revoke insert, update, delete on public.game_scores from anon, authenticated;

insert into public.app_settings (key, value, is_public, description) values
  ('limits.game_scores_per_hour', '30', false, 'Rate limit: game score submissions per user per hour'),
  ('limits.dating_likes_per_day', '100', false, 'Rate limit: Soul Match likes per user per day')
on conflict (key) do nothing;

create or replace function public.submit_game_score(_game text, _score integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); g public.game_catalog; n bigint; prev integer; best boolean;
begin
  if v is null then raise exception 'sign in to save your score' using errcode = '28000'; end if;
  if not private.setting_bool('features.games', true) then raise exception 'games are switched off right now' using errcode = '42501'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to play right now' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = v and is_demo) then
    raise exception 'demo beings are not ranked' using errcode = '42501';
  end if;
  select * into g from public.game_catalog where key = lower(btrim(coalesce(_game, ''))) and active;
  if g.key is null then raise exception 'unknown game' using errcode = '22023'; end if;
  if _score is null or _score < g.min_score or _score > g.max_score then
    raise exception 'that score is outside what % allows', g.name using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('game_scores:' || v::text));
  select count(*) into n from public.game_scores where user_id = v and created_at > now() - interval '1 hour';
  perform private.rate_limit('game scores this hour', n, private.setting_int('limits.game_scores_per_hour', 30));
  select case when g.lower_is_better then min(score) else max(score) end into prev
    from public.game_scores where user_id = v and game = g.key;
  best := prev is null or (case when g.lower_is_better then _score < prev else _score > prev end);
  insert into public.game_scores (game, user_id, score) values (g.key, v, _score);
  return jsonb_build_object('stored', true, 'game', g.key, 'score', _score, 'personal_best', best, 'previous_best', prev);
end $$;

-- Best score per real, active being for one game (ties: whoever reached it first). Demo beings excluded.
create or replace function public.game_leaderboard(_game text, _limit integer default 25) returns jsonb
language sql stable security definer set search_path = '' as $$
  with g as (select * from public.game_catalog where key = lower(btrim(coalesce(_game, '')))),
  best as (
    select distinct on (s.user_id) s.user_id, s.score, s.created_at
      from public.game_scores s
      join g on g.key = s.game
      join public.profiles p on p.id = s.user_id
     where not p.is_demo and p.account_status = 'active'
       and not private.is_blocked_pair((select auth.uid()), s.user_id)
     order by s.user_id,
              case when g.lower_is_better then s.score end asc,
              case when not g.lower_is_better then s.score end desc,
              s.created_at asc
  ),
  ranked as (
    select b.*, row_number() over (order by
             case when (select lower_is_better from g) then b.score end asc,
             case when not (select lower_is_better from g) then b.score end desc,
             b.created_at asc) as rn
      from best b
  )
  select jsonb_build_object(
    'game', (select key from g), 'name', (select name from g), 'lower_is_better', (select lower_is_better from g),
    'players', (select count(*) from ranked),
    'entries', coalesce((select jsonb_agg(jsonb_build_object('rank', r.rn, 'score', r.score, 'achieved_at', r.created_at,
                  'is_me', r.user_id = (select auth.uid()), 'being', private.pj(r.user_id)) order by r.rn)
                from ranked r where r.rn <= least(greatest(coalesce(_limit, 25), 1), 100)), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', r.rn, 'score', r.score) from ranked r where r.user_id = (select auth.uid())));
$$;

create or replace function public.my_game_bests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.game, jsonb_build_object('best', x.best, 'plays', x.plays)), '{}'::jsonb)
    from (select s.game, case when bool_or(g.lower_is_better) then min(s.score) else max(s.score) end as best, count(*) as plays
            from public.game_scores s join public.game_catalog g on g.key = s.game
           where s.user_id = (select auth.uid()) group by s.game) x;
$$;

-- ═══════════════════════════ Missions: claimable every period ═══════════════════════════
create or replace function public.claim_mission(_mission uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); m public.missions; prog integer; since timestamptz; bal integer;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into m from public.missions where id = _mission and is_active and (expires_at is null or expires_at > now());
  if m.id is null then raise exception 'mission not found' using errcode = 'P0002'; end if;
  since := case m.type when 'daily' then date_trunc('day', now()) when 'weekly' then date_trunc('week', now()) else '-infinity'::timestamptz end;
  perform pg_advisory_xact_lock(hashtext(v::text || m.id::text));
  if exists (select 1 from public.user_missions where user_id = v and mission_id = m.id and claimed and completed_at >= since) then
    raise exception 'already claimed for this period' using errcode = '23505';
  end if;
  prog := private.mission_progress(v, m.requirement_type, m.type);
  if prog < m.requirement_value then raise exception 'mission not complete yet' using errcode = '22023'; end if;
  insert into public.user_missions (user_id, mission_id, progress, completed, claimed, completed_at)
  values (v, m.id, prog, true, true, now())
  on conflict (user_id, mission_id) do update
    set progress = excluded.progress, completed = true, claimed = true, completed_at = excluded.completed_at;
  update public.profiles set starseeds_balance = starseeds_balance + coalesce(m.reward_starseeds, 0),
                             starseeds_lifetime = starseeds_lifetime + coalesce(m.reward_starseeds, 0)
   where id = v returning starseeds_balance into bal;
  return jsonb_build_object('ok', true, 'balance', bal, 'reward', m.reward_starseeds);
end $$;

-- ═════════════════════════════════════ Invites ═════════════════════════════════════
create or replace function public.ensure_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c text; alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789'; i integer; tries integer := 0;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select invite_code into c from public.profiles where id = v;
  if c is not null then return c; end if;
  if exists (select 1 from public.profiles where id = v and is_demo) then raise exception 'demo beings do not invite' using errcode = '42501'; end if;
  loop
    c := '';
    for i in 1 .. 8 loop c := c || substr(alphabet, 1 + floor(random() * length(alphabet))::integer, 1); end loop;
    begin
      update public.profiles set invite_code = c where id = v and invite_code is null;
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 10 then raise exception 'could not create an invite code, try again' using errcode = 'P0001'; end if;
    end;
  end loop;
  return (select invite_code from public.profiles where id = v);
end $$;

create or replace function public.my_referrals(_limit integer default 50) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null else jsonb_build_object(
    'count', (select count(*) from public.profiles p where p.referred_by = (select auth.uid())),
    'beings', coalesce((select jsonb_agg(private.profile_json(p) || jsonb_build_object('joined_at', p.created_at) order by p.created_at desc)
                         from (select * from public.profiles p where p.referred_by = (select auth.uid())
                                order by p.created_at desc limit least(greatest(coalesce(_limit, 50), 1), 100)) p), '[]'::jsonb)) end;
$$;

-- ═══════════════════════════════ Membership waitlist ═══════════════════════════════
create table if not exists public.membership_waitlist (
  user_id uuid not null references public.profiles(id) on delete cascade,
  tier text not null check (tier in ('plus', 'premium', 'authority')),
  created_at timestamptz not null default now(),
  primary key (user_id, tier)
);
alter table public.membership_waitlist enable row level security;
drop policy if exists "membership_waitlist: own read" on public.membership_waitlist;
drop policy if exists "membership_waitlist: own insert" on public.membership_waitlist;
drop policy if exists "membership_waitlist: own delete" on public.membership_waitlist;
create policy "membership_waitlist: own read" on public.membership_waitlist for select to authenticated using (user_id = (select auth.uid()));
create policy "membership_waitlist: own insert" on public.membership_waitlist for insert to authenticated with check (user_id = (select auth.uid()));
create policy "membership_waitlist: own delete" on public.membership_waitlist for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.membership_waitlist from anon, authenticated;
grant select, delete on public.membership_waitlist to authenticated;
grant insert (user_id, tier) on public.membership_waitlist to authenticated;

-- ═══════════════════════════════ Creator analytics ═══════════════════════════════
-- Days are UTC. Counts exclude the author's own views, reactions and replies. Follower growth counts beings
-- who still follow (unfollows delete the row, so growth is "current followers by the day they followed").
create or replace function public.creator_analytics(_days integer default 28) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); d integer := least(greatest(coalesce(_days, 28), 7), 90); today date := (now() at time zone 'utc')::date; since date;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  since := today - (d - 1);
  return (
    with my as (
      select t.id, t.content, t.created_at, t.reply_count, coalesce(cardinality(t.media_urls), 0) as media
        from public.transmissions t where t.author_id = v and t.parent_id is null and t.deleted_at is null),
    rx as (
      select r.transmission_id, r.type, r.created_at from public.reactions r join my on my.id = r.transmission_id
       where r.user_id <> v and r.type in ('resonate', 'activate', 'transmit', 'codex')),
    vw as (
      select pv.transmission_id, pv.created_at from public.post_views pv join my on my.id = pv.transmission_id
       where pv.viewer_id is distinct from v),
    rp as (
      select c.parent_id, c.created_at from public.transmissions c join my on my.id = c.parent_id
       where c.author_id is distinct from v and c.deleted_at is null),
    fl as (select f.created_at from public.follows f where f.following_id = v),
    days as (select (since + i) as day from generate_series(0, d - 1) i)
    select jsonb_build_object(
      'days', d, 'since', since,
      'totals', jsonb_build_object(
        'posts', (select count(*) from my),
        'views', (select count(*) from vw),
        'replies', (select count(*) from rp),
        'followers', (select count(*) from fl),
        'reactions', (select jsonb_build_object('resonate', count(*) filter (where type = 'resonate'), 'activate', count(*) filter (where type = 'activate'),
                                                'transmit', count(*) filter (where type = 'transmit'), 'codex', count(*) filter (where type = 'codex')) from rx)),
      'window', jsonb_build_object(
        'posts', (select count(*) from my where (created_at at time zone 'utc')::date >= since),
        'views', (select count(*) from vw where (created_at at time zone 'utc')::date >= since),
        'replies', (select count(*) from rp where (created_at at time zone 'utc')::date >= since),
        'new_followers', (select count(*) from fl where (created_at at time zone 'utc')::date >= since),
        'reactions', (select jsonb_build_object('resonate', count(*) filter (where type = 'resonate'), 'activate', count(*) filter (where type = 'activate'),
                                                'transmit', count(*) filter (where type = 'transmit'), 'codex', count(*) filter (where type = 'codex'))
                        from rx where (created_at at time zone 'utc')::date >= since)),
      'series', (select jsonb_agg(jsonb_build_object(
          'day', dd.day,
          'views', (select count(*) from vw where (vw.created_at at time zone 'utc')::date = dd.day),
          'reactions', (select count(*) from rx where (rx.created_at at time zone 'utc')::date = dd.day),
          'new_followers', (select count(*) from fl where (fl.created_at at time zone 'utc')::date = dd.day),
          'followers', (select count(*) from fl where fl.created_at is null or (fl.created_at at time zone 'utc')::date <= dd.day)) order by dd.day) from days dd),
      'top_posts', coalesce((select jsonb_agg(x order by (x->>'views')::int + (x->>'reactions')::int desc, x->>'created_at' desc)
          from (select jsonb_build_object('id', my.id, 'excerpt', left(my.content, 140), 'created_at', my.created_at, 'media', my.media,
                         'views', (select count(*) from vw where vw.transmission_id = my.id),
                         'reactions', (select count(*) from rx where rx.transmission_id = my.id and rx.type <> 'codex'),
                         'saves', (select count(*) from rx where rx.transmission_id = my.id and rx.type = 'codex'),
                         'replies', (select count(*) from rp where rp.parent_id = my.id)) as x
                  from my order by (select count(*) from vw where vw.transmission_id = my.id) + (select count(*) from rx where rx.transmission_id = my.id) desc, my.created_at desc
                  limit 5) t), '[]'::jsonb)
    ));
end $$;

-- ═════════════════════════════════════ Soul Match ═════════════════════════════════════
create table if not exists public.dating_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  identity text not null default 'nonbinary' check (identity in ('woman', 'man', 'nonbinary')),
  show_me text not null default 'everyone' check (show_me in ('women', 'men', 'everyone')),
  intent text not null default 'any' check (intent in ('relationship', 'connection', 'friends', 'casual', 'any')),
  age smallint check (age is null or age between 18 and 120),
  city text check (city is null or char_length(city) <= 60),
  bio text not null default '' check (char_length(bio) <= 160),
  interests text[] not null default '{}' check (cardinality(interests) <= 6),
  prompt_q text check (prompt_q is null or char_length(prompt_q) <= 80),
  prompt_a text check (prompt_a is null or char_length(prompt_a) <= 120),
  age_confirmed_18 boolean not null check (age_confirmed_18),
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_dating_profiles_visible on public.dating_profiles (created_at desc) where visible;

create table if not exists public.dating_likes (
  liker uuid not null references public.profiles(id) on delete cascade,
  likee uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (liker, likee),
  check (liker <> likee)
);
create index if not exists idx_dating_likes_likee on public.dating_likes (likee, created_at desc);

create table if not exists public.dating_passes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  target uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target),
  check (user_id <> target)
);

-- May _viewer see _target in Soul Match? Both opted in and visible, target active and not demo, not blocked.
create or replace function private.dating_visible_to(_target uuid, _viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _viewer is not null and _target is not null and _target <> _viewer
     and exists (select 1 from public.dating_profiles me where me.user_id = _viewer and me.visible)
     and exists (select 1 from public.dating_profiles d join public.profiles p on p.id = d.user_id
                  where d.user_id = _target and d.visible and not p.is_demo)
     and private.is_active_user(_target)
     and not private.is_blocked_pair(_viewer, _target);
$$;

create or replace function private.dating_profiles_before_write() returns trigger
language plpgsql set search_path = '' as $$
declare x text; clean text[] := '{}';
begin
  if private.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := (select auth.uid());
    new.created_at := now();
    if not private.setting_bool('features.dating', true) then raise exception 'Soul Match is switched off right now' using errcode = '42501'; end if;
    if exists (select 1 from public.profiles where id = new.user_id and is_demo) then
      raise exception 'demo beings cannot join Soul Match' using errcode = '42501';
    end if;
  else
    new.user_id := old.user_id; new.created_at := old.created_at;
  end if;
  if not private.is_active_user(new.user_id) then raise exception 'account is not allowed to use Soul Match right now' using errcode = '42501'; end if;
  new.updated_at := now();
  new.bio := btrim(coalesce(new.bio, ''));
  new.city := nullif(btrim(coalesce(new.city, '')), '');
  new.prompt_q := nullif(btrim(coalesce(new.prompt_q, '')), '');
  new.prompt_a := nullif(btrim(coalesce(new.prompt_a, '')), '');
  if new.prompt_a is null then new.prompt_q := null; end if;
  foreach x in array coalesce(new.interests, '{}') loop
    x := btrim(x);
    if char_length(x) between 1 and 30 and not (x = any(clean)) then clean := clean || x; end if;
  end loop;
  new.interests := clean[1:6];
  return new;
end $$;
drop trigger if exists dating_profiles_before_write on public.dating_profiles;
create trigger dating_profiles_before_write before insert or update on public.dating_profiles
  for each row execute function private.dating_profiles_before_write();

-- Leaving Soul Match removes every like and pass involving the being.
create or replace function private.dating_profiles_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.dating_likes where liker = old.user_id or likee = old.user_id;
  delete from public.dating_passes where user_id = old.user_id or target = old.user_id;
  return old;
end $$;
drop trigger if exists dating_profiles_after_delete on public.dating_profiles;
create trigger dating_profiles_after_delete after delete on public.dating_profiles
  for each row execute function private.dating_profiles_after_delete();

-- Blocking someone also ends any Soul Match connection between the pair.
create or replace function private.dating_after_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.dating_likes where (liker = new.blocker_id and likee = new.blocked_id) or (liker = new.blocked_id and likee = new.blocker_id);
  return new;
end $$;
drop trigger if exists blocks_after_insert_dating on public.blocks;
create trigger blocks_after_insert_dating after insert on public.blocks for each row execute function private.dating_after_block();

alter table public.dating_profiles enable row level security;
alter table public.dating_likes enable row level security;
alter table public.dating_passes enable row level security;
drop policy if exists "dating_profiles: own or visible match pool" on public.dating_profiles;
drop policy if exists "dating_profiles: opt in as yourself" on public.dating_profiles;
drop policy if exists "dating_profiles: edit own" on public.dating_profiles;
drop policy if exists "dating_profiles: leave" on public.dating_profiles;
create policy "dating_profiles: own or visible match pool" on public.dating_profiles for select to authenticated
  using (user_id = (select auth.uid()) or private.dating_visible_to(user_id, (select auth.uid())));
create policy "dating_profiles: opt in as yourself" on public.dating_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "dating_profiles: edit own" on public.dating_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dating_profiles: leave" on public.dating_profiles for delete to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "dating_likes: own likes" on public.dating_likes;
create policy "dating_likes: own likes" on public.dating_likes for select to authenticated using (liker = (select auth.uid()));
drop policy if exists "dating_passes: own passes" on public.dating_passes;
create policy "dating_passes: own passes" on public.dating_passes for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.dating_profiles, public.dating_likes, public.dating_passes from anon, authenticated;
grant select, delete on public.dating_profiles to authenticated;
grant insert (user_id, identity, show_me, intent, age, city, bio, interests, prompt_q, prompt_a, age_confirmed_18, visible) on public.dating_profiles to authenticated;
grant update (identity, show_me, intent, age, city, bio, interests, prompt_q, prompt_a, visible) on public.dating_profiles to authenticated;
grant select on public.dating_likes, public.dating_passes to authenticated;

create or replace function private.dating_card(d public.dating_profiles, _viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'user_id', d.user_id, 'being', private.pj(d.user_id), 'identity', d.identity, 'intent', d.intent, 'age', d.age, 'city', d.city,
    'bio', d.bio, 'interests', to_jsonb(d.interests), 'prompt_q', d.prompt_q, 'prompt_a', d.prompt_a, 'joined_at', d.created_at,
    'shared_interests', to_jsonb(coalesce(array(select unnest(d.interests) intersect select unnest(me.interests)), '{}'::text[])),
    'likes_me', exists (select 1 from public.dating_likes l where l.liker = d.user_id and l.likee = _viewer))
  from (select coalesce((select m.interests from public.dating_profiles m where m.user_id = _viewer), '{}'::text[]) as interests) me;
$$;

create or replace function public.dating_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null else jsonb_build_object(
    'enabled', private.setting_bool('features.dating', true),
    'profile', (select to_jsonb(d) from public.dating_profiles d where d.user_id = (select auth.uid())),
    'likes_me', (select count(*) from public.dating_likes l
                  where l.likee = (select auth.uid())
                    and private.dating_visible_to(l.liker, (select auth.uid()))
                    and not exists (select 1 from public.dating_likes m where m.liker = (select auth.uid()) and m.likee = l.liker)),
    'matches', (select count(*) from public.dating_likes a join public.dating_likes b on b.liker = a.likee and b.likee = a.liker
                 where a.liker = (select auth.uid()) and not private.is_blocked_pair(a.liker, a.likee)),
    'likes_today', (select count(*) from public.dating_likes l where l.liker = (select auth.uid()) and l.created_at > now() - interval '1 day'),
    'likes_per_day', private.setting_int('limits.dating_likes_per_day', 100)) end;
$$;

-- The deck: real, opted-in, visible, compatible beings the caller has not acted on. Beings who already
-- liked the caller come first (they are labeled "Likes you" on the card), then shared interests, then newest.
create or replace function public.dating_deck(_limit integer default 20, _intent text default null, _species text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); me public.dating_profiles;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not private.setting_bool('features.dating', true) then raise exception 'Soul Match is switched off right now' using errcode = '42501'; end if;
  select * into me from public.dating_profiles where user_id = v;
  if me.user_id is null then raise exception 'create your Soul Match profile first' using errcode = 'P0002'; end if;
  if not me.visible then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(c.card order by c.likes_me desc, c.shared desc, c.created_at desc)
      from (
        select private.dating_card(d, v) as card,
               exists (select 1 from public.dating_likes l where l.liker = d.user_id and l.likee = v) as likes_me,
               cardinality(array(select unnest(d.interests) intersect select unnest(me.interests))) as shared,
               d.created_at
          from public.dating_profiles d
          join public.profiles p on p.id = d.user_id
         where d.user_id <> v and d.visible and not p.is_demo
           and private.is_active_user(d.user_id)
           and not private.is_blocked_pair(v, d.user_id)
           and (me.show_me = 'everyone' or (me.show_me = 'women' and d.identity = 'woman') or (me.show_me = 'men' and d.identity = 'man'))
           and (d.show_me = 'everyone' or (d.show_me = 'women' and me.identity = 'woman') or (d.show_me = 'men' and me.identity = 'man'))
           and not exists (select 1 from public.dating_likes l where l.liker = v and l.likee = d.user_id)
           and not exists (select 1 from public.dating_passes s where s.user_id = v and s.target = d.user_id and s.created_at > now() - interval '30 days')
           and (_intent is null or d.intent = _intent)
           and (_species is null or p.species::text = _species)
         order by 2 desc, 3 desc, d.created_at desc
         limit least(greatest(coalesce(_limit, 20), 1), 50)
      ) c), '[]'::jsonb);
end $$;

create or replace function public.dating_like(_target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); n bigint; mutual boolean; cid uuid; k text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if not private.setting_bool('features.dating', true) then raise exception 'Soul Match is switched off right now' using errcode = '42501'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to use Soul Match right now' using errcode = '42501'; end if;
  if not exists (select 1 from public.dating_profiles where user_id = v and visible) then
    raise exception 'turn on your Soul Match profile first' using errcode = '42501';
  end if;
  if not private.dating_visible_to(_target, v) then raise exception 'this being is not available in Soul Match' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtext('dating:' || least(v::text, _target::text) || greatest(v::text, _target::text)));
  select count(*) into n from public.dating_likes where liker = v and created_at > now() - interval '1 day';
  perform private.rate_limit('Soul Match likes today', n, private.setting_int('limits.dating_likes_per_day', 100));
  insert into public.dating_likes (liker, likee) values (v, _target) on conflict do nothing;
  delete from public.dating_passes where user_id = v and target = _target;
  mutual := exists (select 1 from public.dating_likes where liker = _target and likee = v);
  if mutual then
    -- A match opens a DM with the same rules as start_conversation (blocks, DM privacy). Both beings
    -- consented by liking each other, so a pending request is accepted. If DM privacy refuses, the match
    -- still stands and both are notified; they can follow each other to open a chat.
    begin
      cid := public.start_conversation(_target);
      update public.conversation_members set request_state = 'accepted'
       where conversation_id = cid and user_id in (v, _target) and request_state = 'pending';
    exception when others then cid := null;
    end;
    k := 'dating_match:' || least(v::text, _target::text) || ':' || greatest(v::text, _target::text);
    perform private.notify(_target, v, 'dating_match', 'profile', v,
      jsonb_build_object('handle', private.handle_of(v), 'text', 'matched with you in Soul Match', 'conversation_id', cid), k);
    perform private.notify(v, _target, 'dating_match', 'profile', _target,
      jsonb_build_object('handle', private.handle_of(_target), 'text', 'matched with you in Soul Match', 'conversation_id', cid), k);
  end if;
  return jsonb_build_object('matched', mutual, 'conversation_id', cid, 'being', case when mutual then private.pj(_target) end);
end $$;

create or replace function public.dating_pass(_target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _target is null or _target = v or not exists (select 1 from public.dating_profiles where user_id = v) then
    raise exception 'create your Soul Match profile first' using errcode = 'P0002';
  end if;
  insert into public.dating_passes (user_id, target) values (v, _target)
  on conflict (user_id, target) do update set created_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Undo the caller's last decision on a being: removes a pass, or a like that has not become a match.
create or replace function public.dating_undo(_target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); n integer := 0; m integer := 0;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from public.dating_passes where user_id = v and target = _target;
  get diagnostics n = row_count;
  if not exists (select 1 from public.dating_likes where liker = _target and likee = v) then
    delete from public.dating_likes where liker = v and likee = _target;
    get diagnostics m = row_count;
  end if;
  return jsonb_build_object('ok', n + m > 0);
end $$;

create or replace function public.dating_unmatch(_target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from public.dating_likes where (liker = v and likee = _target) or (liker = _target and likee = v);
  insert into public.dating_passes (user_id, target) values (v, _target), (_target, v)
  on conflict (user_id, target) do update set created_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.dating_matches() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.dating_card(d, (select auth.uid()))
           || jsonb_build_object('matched_at', greatest(a.created_at, b.created_at),
                                 'conversation_id', (select c.id from public.conversations c
                                                      where c.dm_key = least(a.liker::text, a.likee::text) || ':' || greatest(a.liker::text, a.likee::text)))
           order by greatest(a.created_at, b.created_at) desc), '[]'::jsonb)
    from public.dating_likes a
    join public.dating_likes b on b.liker = a.likee and b.likee = a.liker
    join public.dating_profiles d on d.user_id = a.likee
    join public.profiles p on p.id = a.likee
   where a.liker = (select auth.uid()) and not p.is_demo and not private.is_blocked_pair(a.liker, a.likee);
$$;

-- ═════════════════════════════════════ Ads hardening ═════════════════════════════════════
-- Ownership: campaigns attach to the caller's own ad account; creatives and targeting to the caller's own campaigns.
drop policy if exists "Owners create campaigns" on public.ad_campaigns;
create policy "Owners create campaigns" on public.ad_campaigns for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.ad_accounts a where a.id = account_id and a.owner_id = (select auth.uid())));
drop policy if exists "Owners write creatives" on public.ad_creatives;
create policy "Owners write creatives" on public.ad_creatives for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.ad_campaigns c where c.id = campaign_id and c.owner_id = (select auth.uid())));
drop policy if exists "Owners update creatives" on public.ad_creatives;
create policy "Owners update creatives" on public.ad_creatives for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.ad_campaigns c where c.id = campaign_id and c.owner_id = (select auth.uid())));
drop policy if exists "Owners write targeting" on public.ad_targeting;
create policy "Owners write targeting" on public.ad_targeting for insert to authenticated
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.ad_campaigns c where c.id = campaign_id and c.owner_id = (select auth.uid())));
drop policy if exists "Owners update targeting" on public.ad_targeting;
create policy "Owners update targeting" on public.ad_targeting for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.ad_campaigns c where c.id = campaign_id and c.owner_id = (select auth.uid())));
-- Review rows are written by ad_submit_for_review() / ad_review_decide() only.
drop policy if exists "Owners create own review row" on public.ad_reviews;

-- Column privileges: no client-set status, balance or review decision; no writes to delivery logs.
revoke insert, update on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting from authenticated;
revoke insert, update, delete on public.ad_reviews, public.ad_impressions, public.ad_clicks, public.ad_conversions from authenticated;
revoke insert, update, delete on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting,
  public.ad_reviews, public.ad_impressions, public.ad_clicks, public.ad_conversions from anon;
grant insert (owner_id, name, currency) on public.ad_accounts to authenticated;
grant update (name) on public.ad_accounts to authenticated;
grant insert (account_id, owner_id, name, objective, daily_budget_cents, lifetime_budget_cents, bid_cpm_cents, start_date, end_date) on public.ad_campaigns to authenticated;
grant update (name, objective, daily_budget_cents, lifetime_budget_cents, bid_cpm_cents, start_date, end_date) on public.ad_campaigns to authenticated;
grant insert (campaign_id, owner_id, format, headline, body, media_url, cta_label, destination_url, in_app_target) on public.ad_creatives to authenticated;
grant update (headline, body, media_url, cta_label, destination_url, in_app_target) on public.ad_creatives to authenticated;
grant insert (campaign_id, owner_id, species, communities, interests, hashtags, locations, languages) on public.ad_targeting to authenticated;
grant update (species, communities, interests, hashtags, locations, languages) on public.ad_targeting to authenticated;

create or replace function private.ad_accounts_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then new.owner_id := (select auth.uid()); new.balance_cents := 0; new.created_at := now(); end if;
  new.name := left(btrim(coalesce(new.name, '')), 80);
  if new.name = '' then new.name := 'My ad account'; end if;
  if new.currency is distinct from 'usd' then new.currency := 'usd'; end if;
  return new;
end $$;
drop trigger if exists ad_accounts_before_write on public.ad_accounts;
create trigger ad_accounts_before_write before insert or update on public.ad_accounts for each row execute function private.ad_accounts_before_write();

create or replace function private.ad_campaigns_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if not private.is_active_user((select auth.uid())) then raise exception 'account is not allowed to advertise right now' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then new.owner_id := (select auth.uid()); new.status := 'draft'; new.created_at := now(); end if;
  new.updated_at := now();
  new.name := btrim(coalesce(new.name, ''));
  if char_length(new.name) not between 1 and 80 then raise exception 'campaign names are 1–80 characters' using errcode = '22023'; end if;
  if new.daily_budget_cents not between 0 and 10000000 or new.lifetime_budget_cents not between 0 and 100000000 then
    raise exception 'budget is out of range' using errcode = '22023';
  end if;
  if new.bid_cpm_cents not between 1 and 100000 then raise exception 'bid is out of range' using errcode = '22023'; end if;
  if new.start_date is not null and new.end_date is not null and new.end_date <= new.start_date then
    raise exception 'the end date must be after the start date' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists ad_campaigns_before_write on public.ad_campaigns;
create trigger ad_campaigns_before_write before insert or update on public.ad_campaigns for each row execute function private.ad_campaigns_before_write();

create or replace function private.ad_creatives_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then new.owner_id := (select auth.uid()); new.created_at := now(); end if;
  new.headline := btrim(coalesce(new.headline, ''));
  new.body := nullif(btrim(coalesce(new.body, '')), '');
  new.cta_label := nullif(btrim(coalesce(new.cta_label, '')), '');
  new.destination_url := nullif(btrim(coalesce(new.destination_url, '')), '');
  new.media_url := nullif(btrim(coalesce(new.media_url, '')), '');
  new.in_app_target := nullif(btrim(coalesce(new.in_app_target, '')), '');
  if char_length(new.headline) not between 1 and 60 then raise exception 'headlines are 1–60 characters' using errcode = '22023'; end if;
  if char_length(coalesce(new.body, '')) > 240 then raise exception 'ad text is limited to 240 characters' using errcode = '22001'; end if;
  if char_length(coalesce(new.cta_label, '')) > 20 then raise exception 'button labels are limited to 20 characters' using errcode = '22001'; end if;
  if new.destination_url is not null and (char_length(new.destination_url) > 2000 or new.destination_url !~ '^https://[^\s<>"]{3,}$') then
    raise exception 'the link must be a full https:// address' using errcode = '22023';
  end if;
  if new.media_url is not null and (char_length(new.media_url) > 2000 or new.media_url !~ '^https://[^\s<>"]{3,}$') then raise exception 'images must be https URLs' using errcode = '22023'; end if;
  if new.in_app_target is not null and new.in_app_target !~ '^/[A-Za-z0-9/_@.-]{0,199}$' then
    raise exception 'in-app targets are Alienbook paths such as /profile/handle' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists ad_creatives_before_write on public.ad_creatives;
create trigger ad_creatives_before_write before insert or update on public.ad_creatives for each row execute function private.ad_creatives_before_write();

create or replace function private.ad_targeting_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then new.owner_id := (select auth.uid()); end if;
  if cardinality(new.species) > 22 or cardinality(new.communities) > 20 or cardinality(new.interests) > 20
     or cardinality(new.hashtags) > 20 or cardinality(new.locations) > 20 or cardinality(new.languages) > 20 then
    raise exception 'too many targeting options' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists ad_targeting_before_write on public.ad_targeting;
create trigger ad_targeting_before_write before insert or update on public.ad_targeting for each row execute function private.ad_targeting_before_write();

-- Any client edit to an approved or pending campaign's creative/targeting sends it back to review.
create or replace function private.ad_mark_for_review(_campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Called from the invoker trigger below, so it only ever touches the caller's own campaign.
  update public.ad_campaigns set status = 'pending', updated_at = now()
   where id = _campaign and owner_id = (select auth.uid()) and status in ('active', 'pending');
  if found then
    insert into public.ad_reviews (campaign_id, decision) values (_campaign, 'pending')
    on conflict (campaign_id) do update set decision = 'pending', reason = null, reviewer_id = null, reviewed_at = null, created_at = now();
  end if;
end $$;
revoke execute on function private.ad_mark_for_review(uuid) from public, anon;
grant execute on function private.ad_mark_for_review(uuid) to authenticated;
create or replace function private.ad_content_after_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not private.is_trusted() then perform private.ad_mark_for_review(new.campaign_id); end if;
  return null;
end $$;
drop trigger if exists ad_creatives_after_write on public.ad_creatives;
create trigger ad_creatives_after_write after insert or update on public.ad_creatives for each row execute function private.ad_content_after_write();
drop trigger if exists ad_targeting_after_write on public.ad_targeting;
create trigger ad_targeting_after_write after insert or update on public.ad_targeting for each row execute function private.ad_content_after_write();

create or replace function public.ad_submit_for_review(_campaign uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.ad_campaigns;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into c from public.ad_campaigns where id = _campaign and owner_id = v;
  if c.id is null then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  if c.status not in ('draft', 'rejected', 'paused') then raise exception 'this campaign is already % ', c.status using errcode = '22023'; end if;
  if not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and char_length(cr.headline) > 0
                  and (cr.destination_url is not null or cr.in_app_target is not null)) then
    raise exception 'add an ad with a headline and a link before submitting' using errcode = '22023';
  end if;
  update public.ad_campaigns set status = 'pending', updated_at = now() where id = c.id;
  insert into public.ad_reviews (campaign_id, decision) values (c.id, 'pending')
  on conflict (campaign_id) do update set decision = 'pending', reason = null, reviewer_id = null, reviewed_at = null, created_at = now();
  return jsonb_build_object('ok', true, 'status', 'pending', 'serving', private.setting_bool('features.ads', false));
end $$;

create or replace function public.ad_set_paused(_campaign uuid, _paused boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.ad_campaigns; approved boolean; st text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into c from public.ad_campaigns where id = _campaign and owner_id = v;
  if c.id is null then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  approved := exists (select 1 from public.ad_reviews r where r.campaign_id = c.id and r.decision = 'approved');
  if _paused then
    if c.status not in ('active', 'pending') then raise exception 'only running or in-review campaigns can be paused' using errcode = '22023'; end if;
    st := 'paused';
  else
    if c.status <> 'paused' then raise exception 'this campaign is not paused' using errcode = '22023'; end if;
    st := case when approved then 'active' else 'draft' end;
  end if;
  update public.ad_campaigns set status = st, updated_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'status', st);
end $$;

-- Staff decision on a submitted campaign (moderator console). Approval alone does not serve ads while
-- features.ads is off.
create or replace function public.ad_review_decide(_campaign uuid, _decision text, _reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); st text;
begin
  if not private.is_staff(array['super_admin', 'admin', 'moderator']) then raise exception 'staff only' using errcode = '42501'; end if;
  if _decision not in ('approved', 'rejected') then raise exception 'decision must be approved or rejected' using errcode = '22023'; end if;
  update public.ad_reviews set decision = _decision, reason = left(_reason, 500), reviewer_id = v, reviewed_at = now()
   where campaign_id = _campaign and decision = 'pending';
  if not found then raise exception 'no pending review for this campaign' using errcode = 'P0002'; end if;
  st := case when _decision = 'approved' then 'active' else 'rejected' end;
  update public.ad_campaigns set status = st, updated_at = now() where id = _campaign and status = 'pending';
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (v, 'ad_review_' || _decision, 'ad_campaign', _campaign::text, jsonb_build_object('reason', left(_reason, 500)));
  return jsonb_build_object('ok', true, 'status', st);
end $$;

-- Delivery: nothing serves or is counted while features.ads is off; only approved, active campaigns serve.
create or replace function public.serve_ads(_viewer_species text default null, _format text default 'feed', _limit integer default 3)
returns table(campaign_id uuid, creative_id uuid, objective text, format text, headline text, body text, media_url text, cta_label text, destination_url text, in_app_target text)
language sql stable security definer set search_path = '' as $$
  select c.id, cr.id, c.objective, cr.format, cr.headline, cr.body, cr.media_url, cr.cta_label, cr.destination_url, cr.in_app_target
    from public.ad_campaigns c
    join public.ad_creatives cr on cr.campaign_id = c.id and cr.format = _format
    join public.ad_reviews rv on rv.campaign_id = c.id and rv.decision = 'approved'
    left join public.ad_targeting t on t.campaign_id = c.id
   where private.setting_bool('features.ads', false)
     and c.status = 'active'
     and (c.start_date is null or c.start_date <= now())
     and (c.end_date is null or c.end_date >= now())
     and (c.lifetime_budget_cents = 0 or public.ad_campaign_spend_cents(c.id) < c.lifetime_budget_cents)
     and (t.species is null or coalesce(array_length(t.species, 1), 0) = 0 or (_viewer_species is not null and _viewer_species = any(t.species)))
   order by c.bid_cpm_cents desc, random()
   limit least(greatest(coalesce(_limit, 0), 0), 10);
$$;

create or replace function public.record_ad_impression(_campaign uuid, _creative uuid, _viewer text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare _inserted integer; _budget bigint;
begin
  if not private.setting_bool('features.ads', false) then return false; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return false; end if;
  insert into public.ad_impressions (campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()))
  on conflict (campaign_id, viewer_id, day) do nothing;
  get diagnostics _inserted = row_count;
  if _inserted > 0 then
    select lifetime_budget_cents into _budget from public.ad_campaigns where id = _campaign;
    if _budget is not null and _budget > 0 and public.ad_campaign_spend_cents(_campaign) >= _budget then
      update public.ad_campaigns set status = 'ended', updated_at = now() where id = _campaign and status = 'active';
    end if;
  end if;
  return _inserted > 0;
end $$;

create or replace function public.record_ad_click(_campaign uuid, _creative uuid, _viewer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.setting_bool('features.ads', false) then return; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return; end if;
  insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()));
end $$;

create or replace function public.record_ad_conversion(_campaign uuid, _creative uuid, _viewer text, _value_cents bigint default 0) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.setting_bool('features.ads', false) then return; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return; end if;
  insert into public.ad_conversions (campaign_id, creative_id, viewer_id, user_id, value_cents)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()), greatest(0, least(coalesce(_value_cents, 0), 100000000)));
end $$;

-- Reach estimates count real, active beings only (demo beings never see ads).
create or replace function public.estimate_ad_reach(_species text[] default '{}'::text[], _communities uuid[] default '{}'::uuid[]) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(distinct p.id)::bigint
    from public.profiles p
   where not p.is_demo and p.account_status = 'active'
     and (coalesce(array_length(_species, 1), 0) = 0 or p.species::text = any(_species))
     and (coalesce(array_length(_communities, 1), 0) = 0
          or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any(_communities)));
$$;

-- ═════════════════════════════════════ Grants ═════════════════════════════════════
revoke execute on function public.submit_game_score(text, integer), public.my_game_bests(), public.ensure_invite_code(), public.my_referrals(integer),
  public.creator_analytics(integer), public.dating_summary(), public.dating_deck(integer, text, text), public.dating_like(uuid),
  public.dating_pass(uuid), public.dating_undo(uuid), public.dating_unmatch(uuid), public.dating_matches(),
  public.ad_submit_for_review(uuid), public.ad_set_paused(uuid, boolean), public.ad_review_decide(uuid, text, text),
  public.ad_campaign_stats(uuid), public.ad_account_stats(uuid), public.ad_campaign_timeseries(uuid, integer), public.estimate_ad_reach(text[], uuid[])
  from public, anon;
grant execute on function public.submit_game_score(text, integer), public.my_game_bests(), public.ensure_invite_code(), public.my_referrals(integer),
  public.creator_analytics(integer), public.dating_summary(), public.dating_deck(integer, text, text), public.dating_like(uuid),
  public.dating_pass(uuid), public.dating_undo(uuid), public.dating_unmatch(uuid), public.dating_matches(),
  public.ad_submit_for_review(uuid), public.ad_set_paused(uuid, boolean), public.ad_review_decide(uuid, text, text),
  public.ad_campaign_stats(uuid), public.ad_account_stats(uuid), public.ad_campaign_timeseries(uuid, integer), public.estimate_ad_reach(text[], uuid[])
  to authenticated;
revoke execute on function public.game_leaderboard(text, integer) from public;
grant execute on function public.game_leaderboard(text, integer) to anon, authenticated;
revoke execute on function private.dating_visible_to(uuid, uuid), private.dating_card(public.dating_profiles, uuid) from public;
grant execute on function private.dating_visible_to(uuid, uuid) to authenticated;
