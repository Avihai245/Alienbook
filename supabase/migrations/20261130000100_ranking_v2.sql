-- 20261130000100 — Organic exposure model v2 ("For you"), recommendations and trending.
-- Design and rationale: docs/08-organic-exposure.md (principles studied in docs/research/x-algorithm-study.md;
-- nothing is copied from X's AGPL code — this is an independent SQL implementation).
--
-- Pipeline for get_feed('best'|'foryou'):
--   1. candidate sources (bounded, index-backed, read under the viewer's RLS):
--        global quality (ranking-key index) · in-network (newest posts of followed beings) ·
--        social proof (posts engaged by beings the viewer follows) · communities the viewer joined ·
--        exploration (newest posts, so every post gets first impressions)
--   2. scoring: weighted engagement (log-damped, engagement-per-view quality, young-account reactions
--      and established reports discounted) × time decay × author reputation × relationship
--      (in-network, affinity, social proof, lineage) × viewer feedback (already seen, "not interested" fatigue)
--   3. heuristics: author diversity decay, guaranteed exploration slots for low-exposure posts / new voices
--   4. every weight is a row in private.ranking_params (override in app_settings 'ranking.*', audited).
-- Sponsored content is never part of this pipeline.

-- ───────────────────────────── parameters ─────────────────────────────
create table if not exists private.ranking_params (
  key text primary key,
  grp text not null,
  label text not null,
  description text not null,
  def numeric not null,
  min numeric not null,
  max numeric not null,
  step numeric not null default 0.1,
  sort integer not null default 0
);
revoke all on private.ranking_params from public, anon, authenticated;

insert into private.ranking_params (key, grp, label, description, def, min, max, step, sort) values
  ('ranking.w_resonate',   'Engagement weights', 'Resonate', 'Weight of one Resonate (like).', 1, 0, 20, 0.1, 10),
  ('ranking.w_activate',   'Engagement weights', 'Activate', 'Weight of one Activate (commitment).', 1.5, 0, 20, 0.1, 11),
  ('ranking.w_transmit',   'Engagement weights', 'Transmit', 'Weight of one Transmit (repost or quote).', 2, 0, 20, 0.1, 12),
  ('ranking.w_codex',      'Engagement weights', 'Codex', 'Weight of one save to Codex (bookmark).', 1.5, 0, 20, 0.1, 13),
  ('ranking.w_reply',      'Engagement weights', 'Reply', 'Weight of one reply. Conversations are the strongest positive signal.', 3, 0, 40, 0.1, 14),
  ('ranking.w_dissonance', 'Engagement weights', 'Dissonance (negative)', 'Penalty for each "Not interested". Negative feedback outweighs any single positive signal.', 10, 0, 100, 0.5, 15),
  ('ranking.w_report',     'Engagement weights', 'Report (negative)', 'Penalty for each open report by an established being.', 20, 0, 500, 1, 16),
  ('ranking.young_discount', 'Trust', 'Young-account reaction discount', 'How much of a reaction made by a brand-new account is ignored (1 = fully ignored). Stops sock-puppet boosting.', 1, 0, 1, 0.05, 20),
  ('ranking.trust_min_age_hours', 'Trust', 'Account age to count (hours)', 'Reactions made before the reacting account is this old do not lift ranking.', 48, 0, 720, 1, 21),
  ('ranking.reputation_floor', 'Trust', 'Reputation floor', 'Score multiplier for an author with the lowest reputation (1 = reputation ignored).', 0.6, 0.1, 1, 0.05, 22),
  ('ranking.half_life_hours', 'Time', 'Half-life (hours)', 'After this many hours a post keeps half of its score. Longer suits a small network, shorter a busy one.', 24, 2, 336, 1, 30),
  ('ranking.fresh_base',   'Time', 'Fresh-post base', 'Base quality every post starts with, so new posts with no engagement are ordered by recency.', 1, 0, 10, 0.1, 31),
  ('ranking.rate_weight',  'Quality', 'Engagement-rate weight', 'How strongly engagement per view moves the score (0 = raw popularity only).', 0.3, 0, 1, 0.05, 40),
  ('ranking.rate_ref',     'Quality', 'Reference engagement rate', 'Weighted engagement per view considered normal.', 0.05, 0.005, 1, 0.005, 41),
  ('ranking.rate_min_views', 'Quality', 'Minimum views for rate', 'Engagement rate is ignored below this many views.', 20, 1, 1000, 1, 42),
  ('ranking.in_network_boost', 'Relationships', 'Following boost', 'Multiplier for posts by beings the viewer follows.', 1.5, 1, 5, 0.05, 50),
  ('ranking.affinity_weight', 'Relationships', 'Affinity weight', 'Lift for authors the viewer recently reacted or replied to (× ln(1 + interactions)).', 0.35, 0, 2, 0.05, 51),
  ('ranking.social_proof_weight', 'Relationships', 'Social-proof weight', 'Lift when beings the viewer follows engaged with the post (× ln(1 + how many)).', 0.25, 0, 2, 0.05, 52),
  ('ranking.lineage_boost', 'Relationships', 'Lineage boost', 'Multiplier for out-of-network posts by the viewer''s own lineage.', 1.1, 1, 3, 0.05, 53),
  ('ranking.explore_slot_every', 'Exploration', 'Exploration slot every N', 'One slot in every N positions is reserved for a low-exposure post (0 = off).', 8, 0, 50, 1, 60),
  ('ranking.explore_window_hours', 'Exploration', 'Exploration window (hours)', 'How long a post stays eligible for exploration slots.', 48, 1, 336, 1, 61),
  ('ranking.explore_views', 'Exploration', 'Exploration exposure budget', 'Exposure (views + weighted engagement) after which the exploration lift has faded to about a third; posts stop being eligible at three times this.', 30, 1, 10000, 1, 62),
  ('ranking.new_creator_days', 'Exploration', 'New-creator period (days)', 'Authors younger than this get the new-creator lift in exploration.', 14, 0, 180, 1, 63),
  ('ranking.new_creator_boost', 'Exploration', 'New-creator lift', 'Exploration multiplier for new authors in good standing.', 1.3, 1, 5, 0.05, 64),
  ('ranking.author_decay', 'Diversity', 'Same-author decay', 'Each further post of the same author on a page keeps this share of its score.', 0.6, 0.1, 1, 0.05, 70),
  ('ranking.author_floor', 'Diversity', 'Same-author floor', 'Lowest multiplier the same-author decay can reach.', 0.25, 0, 1, 0.05, 71),
  ('ranking.seen_factor', 'Viewer feedback', 'Already-seen factor', 'Multiplier for posts the viewer has seen in the last 3 days.', 0.4, 0, 1, 0.05, 80),
  ('ranking.fatigue_factor', 'Viewer feedback', 'Not-interested fatigue', 'Multiplier applied per "Not interested" the viewer gave the same author in 30 days.', 0.5, 0.05, 1, 0.05, 81),
  ('ranking.pool_global', 'System', 'Global candidate pool', 'How many top posts are read from the ranking index per request.', 300, 60, 600, 10, 90)
on conflict (key) do update set grp = excluded.grp, label = excluded.label, description = excluded.description,
  def = excluded.def, min = excluded.min, max = excluded.max, step = excluded.step, sort = excluded.sort;

-- All effective values as {"w_reply": 3, ...} (override in app_settings, else default).
create or replace function private.ranking_cfg() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(substr(p.key, 9),
           case when jsonb_typeof(s.value) = 'number' then least(greatest((s.value #>> '{}')::numeric, p.min), p.max) else p.def end)
    from private.ranking_params p left join public.app_settings s on s.key = p.key;
$$;
revoke execute on function private.ranking_cfg() from public;
grant execute on function private.ranking_cfg() to anon, authenticated, service_role;

-- ───────────────────────────── author signals (reputation, reach) ─────────────────────────────
create table if not exists public.author_signals (
  author_id uuid primary key references public.profiles(id) on delete cascade,
  reputation real not null default 0.5 check (reputation between 0 and 1),
  strikes integer not null default 0,
  blocks_received integer not null default 0,
  mutes_received integer not null default 0,
  reach_multiplier real not null default 1 check (reach_multiplier between 0 and 1),
  reach_reason text,
  reach_set_by uuid,
  reach_set_at timestamptz,
  reach_expires_at timestamptz,
  computed_at timestamptz not null default now()
);
alter table public.author_signals enable row level security;
revoke all on public.author_signals from anon, authenticated;
create index if not exists idx_author_signals_reach on public.author_signals (reach_set_at desc) where reach_multiplier < 1;
create index if not exists idx_mutes_being_target on public.mutes (target) where target_type = 'being';
create index if not exists idx_post_views_viewer_recent on public.post_views (viewer_id, created_at desc);
create index if not exists idx_post_views_created on public.post_views (created_at desc);
create index if not exists idx_profiles_followers on public.profiles (followers_count desc);
create index if not exists idx_profiles_species_followers on public.profiles (species, followers_count desc);

-- Reputation in [0,1]: account age, follow-ratio dampening (mass-following accounts), confirmed email,
-- platform moderation strikes (90 days) and how many beings blocked or muted the author.
create or replace function private.compute_reputation(_uid uuid) returns real
language plpgsql security definer set search_path = '' as $$
declare p record; confirmed boolean; strikes_n integer; blocks_n integer; mutes_n integer; age_d double precision; rep double precision;
begin
  select id, created_at, followers_count, following_count, account_status, is_demo into p from public.profiles where id = _uid;
  if p.id is null then return null; end if;
  select u.email_confirmed_at is not null into confirmed from auth.users u where u.id = _uid;
  select count(*) into strikes_n from public.transmissions t
   where t.author_id = _uid and t.moderation_state = 'removed' and coalesce(t.moderation_scope, 'platform') = 'platform'
     and t.moderated_at > now() - interval '90 days';
  select count(*) into blocks_n from public.blocks b where b.blocked_id = _uid;
  select count(*) into mutes_n from public.mutes m where m.target_type = 'being' and m.target = _uid::text;
  age_d := greatest(extract(epoch from (now() - p.created_at)) / 86400.0, 0);
  rep := (0.25 + 0.75 * age_d / (age_d + 14.0))
       * case when p.following_count > 100 then greatest(0.3, least(1.0, 2.0 * (p.followers_count + 10.0) / (p.following_count + 10.0))) else 1.0 end
       * case when coalesce(confirmed, false) or p.is_demo then 1.0 else 0.5 end
       * power(0.5, least(strikes_n, 6))
       / (1.0 + (blocks_n + mutes_n)::double precision / (p.followers_count + 20.0));
  if p.account_status not in ('active') and not (p.account_status = 'suspended') then rep := 0; end if;
  rep := least(greatest(rep, 0), 1);
  insert into public.author_signals as s (author_id, reputation, strikes, blocks_received, mutes_received, computed_at)
  values (_uid, rep, strikes_n, blocks_n, mutes_n, now())
  on conflict (author_id) do update set reputation = excluded.reputation, strikes = excluded.strikes,
    blocks_received = excluded.blocks_received, mutes_received = excluded.mutes_received, computed_at = now();
  return rep;
end $$;
revoke execute on function private.compute_reputation(uuid) from public, anon, authenticated;

create or replace function private.refresh_author_signals(_limit integer default 5000) returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select p.id from public.profiles p left join public.author_signals s on s.author_id = p.id
            order by s.computed_at asc nulls first limit least(greatest(coalesce(_limit, 5000), 1), 50000) loop
    perform private.compute_reputation(r.id); n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.refresh_author_signals(integer) from public, anon, authenticated;

-- Kept fresh without a scheduler: once per being per active day, and when moderation or blocks change.
create or replace function private.author_signals_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'user_activity_days' then perform private.compute_reputation(new.user_id);
  elsif tg_table_name = 'blocks' then perform private.compute_reputation(coalesce(new.blocked_id, old.blocked_id));
  elsif tg_table_name = 'transmissions' then perform private.compute_reputation(new.author_id);
  end if;
  return null;
end $$;
drop trigger if exists author_signals_on_activity on public.user_activity_days;
create trigger author_signals_on_activity after insert on public.user_activity_days
  for each row execute function private.author_signals_touch();
drop trigger if exists author_signals_on_block on public.blocks;
create trigger author_signals_on_block after insert or delete on public.blocks
  for each row execute function private.author_signals_touch();
drop trigger if exists author_signals_on_moderation on public.transmissions;
create trigger author_signals_on_moderation after update of moderation_state on public.transmissions
  for each row when (old.moderation_state is distinct from new.moderation_state)
  execute function private.author_signals_touch();

-- ───────────────────────────── young-account reactions ─────────────────────────────
alter table public.transmission_stats add column if not exists young_eng integer not null default 0;

-- A reaction made while the reacting account is younger than ranking.trust_min_age_hours is counted here and
-- subtracted in scoring. The same predicate runs on delete, so the counter stays symmetric.
create or replace function private.reactions_young_eng() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; born timestamptz; hrs numeric;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.type::text not in ('resonate', 'activate', 'transmit', 'codex') then return null; end if;
  select p.created_at into born from public.profiles p where p.id = r.user_id;
  if born is null then return null; end if;
  hrs := coalesce((private.ranking_cfg() ->> 'trust_min_age_hours')::numeric, 48);
  if r.created_at < born + make_interval(mins => (hrs * 60)::integer) then
    if tg_op = 'INSERT' then
      insert into public.transmission_stats as s (transmission_id, views, young_eng) values (r.transmission_id, 0, 1)
        on conflict (transmission_id) do update set young_eng = s.young_eng + 1;
    else
      update public.transmission_stats set young_eng = greatest(young_eng - 1, 0) where transmission_id = r.transmission_id;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists reactions_young_eng on public.reactions;
create trigger reactions_young_eng after insert or delete on public.reactions
  for each row execute function private.reactions_young_eng();

-- ───────────────────────────── viewer context ─────────────────────────────
-- Everything personal the ranker needs, read once per request. Only for the caller themself (or staff preview).
create or replace function private.viewer_context(
  _viewer uuid,
  out fl uuid[], out muted uuid[], out kw text[], out dis uuid[], out seen uuid[],
  out fat_authors uuid[], out fat_n integer[], out aff_authors uuid[], out aff_n integer[],
  out sp_ids uuid[], out sp_n integer[], out species text, out communities uuid[]
) language plpgsql stable security definer set search_path = '' as $$
begin
  fl := '{}'; muted := '{}'; kw := '{}'; dis := '{}'; seen := '{}'; fat_authors := '{}'; fat_n := '{}';
  aff_authors := '{}'; aff_n := '{}'; sp_ids := '{}'; sp_n := '{}'; communities := '{}';
  if _viewer is null then return; end if;
  if _viewer is distinct from (select auth.uid()) and not private.is_staff(array['super_admin', 'admin']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  select coalesce(array_agg(f.following_id), '{}') into fl from public.follows f where f.follower_id = _viewer;
  select coalesce(array_agg(m.target::uuid) filter (where m.target_type = 'being' and m.target ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'), '{}'),
         coalesce(array_agg(lower(m.target)) filter (where m.target_type = 'keyword' and m.target <> ''), '{}')
    into muted, kw from public.mutes m where m.muter_id = _viewer;
  select p.species::text into species from public.profiles p where p.id = _viewer;
  select coalesce(array_agg(x.transmission_id), '{}') into dis from (
    select r.transmission_id from public.reactions r where r.user_id = _viewer and r.type = 'dissonance'
     order by r.created_at desc limit 1000) x;
  select coalesce(array_agg(x.a), '{}'), coalesce(array_agg(x.n), '{}') into fat_authors, fat_n from (
    select t.author_id as a, count(*)::integer as n
      from public.reactions r join public.transmissions t on t.id = r.transmission_id
     where r.user_id = _viewer and r.type = 'dissonance' and r.created_at > now() - interval '30 days'
     group by 1 limit 300) x;
  select coalesce(array_agg(x.transmission_id), '{}') into seen from (
    select distinct pv.transmission_id from (
      select v.transmission_id from public.post_views v
       where v.viewer_id = _viewer and v.created_at > now() - interval '3 days'
       order by v.created_at desc limit 2000) pv) x;
  -- affinity (RealGraph-lite): who the viewer reacted or replied to in the last 30 days
  select coalesce(array_agg(y.a), '{}'), coalesce(array_agg(y.n), '{}') into aff_authors, aff_n from (
    select x.a, count(*)::integer as n from (
      (select t.author_id as a from public.reactions r join public.transmissions t on t.id = r.transmission_id
        where r.user_id = _viewer and r.type in ('resonate', 'activate', 'transmit', 'codex') and r.created_at > now() - interval '30 days'
        order by r.created_at desc limit 400)
      union all
      (select t.root_author_id from public.transmissions t
        where t.author_id = _viewer and t.parent_id is not null and t.created_at > now() - interval '30 days'
        order by t.created_at desc limit 200)
    ) x where x.a is not null and x.a <> _viewer group by 1 order by 2 desc limit 300) y;
  -- social proof: posts that beings the viewer follows resonated with or transmitted in the last 72 hours
  select coalesce(array_agg(y.id), '{}'), coalesce(array_agg(y.n), '{}') into sp_ids, sp_n from (
    select x.transmission_id as id, count(distinct x.a)::integer as n
      from unnest(fl[1:300]) a(a)
      cross join lateral (
        select r.transmission_id, a.a from public.reactions r
         where r.user_id = a.a and r.type in ('resonate', 'transmit') and r.created_at > now() - interval '72 hours'
         order by r.created_at desc limit 20) x
     group by 1 order by 2 desc limit 120) y;
  select coalesce(array_agg(x.community_id), '{}') into communities from (
    select cm.community_id from public.community_members cm where cm.user_id = _viewer limit 60) x;
end $$;
revoke execute on function private.viewer_context(uuid) from public;
grant execute on function private.viewer_context(uuid) to anon, authenticated, service_role;

-- Per-candidate signals the viewer cannot read directly (view counters, author reputation, open reports).
create or replace function private.post_signals(_ids uuid[])
returns table (id uuid, views bigint, young integer, reports integer, rep real, reach real,
               followers integer, author_created timestamptz, species text)
language sql stable security definer set search_path = '' as $$
  select t.id, coalesce(st.views, 0), coalesce(st.young_eng, 0),
         coalesce((select count(*)::integer from public.reports r
                    where r.target_type in ('transmission', 'comment') and r.target_id = t.id::text
                      and r.status in ('open', 'reviewing') and private.is_established_reporter(r.reporter_id)), 0),
         coalesce(sig.reputation, 0.5)::real,
         coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1)::real,
         p.followers_count, p.created_at, p.species::text
    from public.transmissions t
    join public.profiles p on p.id = t.author_id
    left join public.transmission_stats st on st.transmission_id = t.id
    left join public.author_signals sig on sig.author_id = t.author_id
   where t.id = any (_ids);
$$;
revoke execute on function private.post_signals(uuid[]) from public;
grant execute on function private.post_signals(uuid[]) to anon, authenticated, service_role;

-- ───────────────────────────── the ranker ─────────────────────────────
-- Returns the whole ranked pool for one viewer (callers page over `pos`). Runs as the caller, so RLS decides
-- which rows exist; `_enforce` adds the same rule explicitly for staff previews (which run as the owner).
drop function if exists private.for_you(uuid, boolean, boolean);
create or replace function private.for_you(_viewer uuid, _enforce boolean default false, _debug boolean default false)
returns table (post public.transmissions, score double precision, pos double precision, reason text, source text, parts jsonb)
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare
  cfg jsonb := private.ranking_cfg();
  w_res float8 := (cfg ->> 'w_resonate')::float8; w_act float8 := (cfg ->> 'w_activate')::float8;
  w_tr float8 := (cfg ->> 'w_transmit')::float8; w_cx float8 := (cfg ->> 'w_codex')::float8;
  w_rep float8 := (cfg ->> 'w_reply')::float8; w_dis float8 := (cfg ->> 'w_dissonance')::float8;
  w_report float8 := (cfg ->> 'w_report')::float8; young_disc float8 := (cfg ->> 'young_discount')::float8;
  rep_floor float8 := (cfg ->> 'reputation_floor')::float8; half_life float8 := (cfg ->> 'half_life_hours')::float8;
  fresh_base float8 := (cfg ->> 'fresh_base')::float8; rate_w float8 := (cfg ->> 'rate_weight')::float8;
  rate_ref float8 := (cfg ->> 'rate_ref')::float8; rate_min float8 := (cfg ->> 'rate_min_views')::float8;
  in_boost float8 := (cfg ->> 'in_network_boost')::float8; aff_w float8 := (cfg ->> 'affinity_weight')::float8;
  sp_w float8 := (cfg ->> 'social_proof_weight')::float8; lin_boost float8 := (cfg ->> 'lineage_boost')::float8;
  ex_every float8 := (cfg ->> 'explore_slot_every')::float8; ex_window float8 := (cfg ->> 'explore_window_hours')::float8;
  ex_views float8 := (cfg ->> 'explore_views')::float8; nc_days float8 := (cfg ->> 'new_creator_days')::float8;
  nc_boost float8 := (cfg ->> 'new_creator_boost')::float8; a_decay float8 := (cfg ->> 'author_decay')::float8;
  a_floor float8 := (cfg ->> 'author_floor')::float8; seen_f float8 := (cfg ->> 'seen_factor')::float8;
  fat_f float8 := (cfg ->> 'fatigue_factor')::float8; pool integer := (cfg ->> 'pool_global')::integer;
  vc record; v uuid := _viewer; muted uuid[]; kw text[]; dis uuid[]; fl uuid[]; net uuid[];
  cand public.transmissions[];
begin
  select * into vc from private.viewer_context(_viewer);
  muted := vc.muted; kw := vc.kw; dis := vc.dis; fl := vc.fl;
  net := case when v is null then fl else fl || v end;

  select array_agg(x.t) into cand from (
    -- global quality: read in ranking-key order from the index
    (select t from public.transmissions t
      where t.parent_id is null and t.deleted_at is null and t.created_at > now() - interval '30 days'
        and (not _enforce or private.can_view_transmission(t.id, v))
        and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by private.t_best_key(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count, t.created_at) desc
      limit pool)
    union all
    -- in-network: up to 10 posts per followed being (and the viewer) from the last 7 days, newest 200
    (select y.t from (
       select z.t from unnest(net) a(id)
       cross join lateral (
         select t from public.transmissions t
          where t.author_id = a.id and t.parent_id is null and t.deleted_at is null
            and t.created_at > now() - interval '7 days'
            and (not _enforce or private.can_view_transmission(t.id, v))
            and not (t.author_id <> v and (t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
          order by t.created_at desc limit 10) z) y
      order by (y.t).created_at desc limit 200)
    union all
    -- social proof: engaged by beings the viewer follows
    (select t from public.transmissions t
      where t.id = any (vc.sp_ids) and t.parent_id is null and t.deleted_at is null
        and t.created_at > now() - interval '14 days'
        and (not _enforce or private.can_view_transmission(t.id, v))
        and not (t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0)))))
    union all
    -- communities the viewer joined: newest 5 each from the last 7 days
    (select z.t from unnest(vc.communities[1:30]) c(id)
      cross join lateral (
        select t from public.transmissions t
         where t.community_id = c.id and t.parent_id is null and t.deleted_at is null
           and t.created_at > now() - interval '7 days'
           and (not _enforce or private.can_view_transmission(t.id, v))
           and not (t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
         order by t.created_at desc limit 5) z)
    union all
    -- exploration: the newest posts, so every post gets first impressions
    (select t from public.transmissions t
      where t.parent_id is null and t.deleted_at is null
        and t.created_at > now() - make_interval(mins => (ex_window * 60)::integer)
        and (not _enforce or private.can_view_transmission(t.id, v))
        and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc limit 80)
  ) x;

  return query
  with c as (
    select distinct on (u.id) u as row from unnest(coalesce(cand, '{}')) u order by u.id
  ), f as (
    select c.row, (c.row).id as id, (c.row).author_id as author_id, (c.row).created_at as ca,
           greatest(extract(epoch from (now() - (c.row).created_at)) / 3600.0, 0.05)::float8 as age_h,
           sg.views::float8 as views, sg.rep::float8 as rep, sg.reach::float8 as reach,
           (sg.author_created > now() - make_interval(days => nc_days::integer)) as new_creator,
           ((c.row).author_id = any (net)) as in_net,
           coalesce(af.n, 0)::float8 as aff, coalesce(sp.n, 0)::float8 as spn, coalesce(ft.n, 0)::float8 as fat,
           ((c.row).id = any (vc.seen) and (c.row).author_id is distinct from v) as seen,
           (vc.species is not null and sg.species = vc.species) as same_lineage,
           ((c.row).community_id is not null and (c.row).community_id = any (vc.communities)) as in_comm,
           greatest(w_res * coalesce((c.row).resonate_count, 0) + w_act * coalesce((c.row).activate_count, 0)
                    + w_tr * coalesce((c.row).transmit_count, 0) + w_cx * coalesce((c.row).codex_count, 0)
                    + w_rep * (c.row).reply_count - w_dis * coalesce((c.row).dissonance_count, 0)
                    - w_report * sg.reports - young_disc * w_res * sg.young, 0)::float8 as e
      from c
      join private.post_signals(array(select (c2.row).id from c c2)) sg on sg.id = (c.row).id
      left join unnest(vc.aff_authors, vc.aff_n) af(a, n) on af.a = (c.row).author_id
      left join unnest(vc.sp_ids, vc.sp_n) sp(id, n) on sp.id = (c.row).id
      left join unnest(vc.fat_authors, vc.fat_n) ft(a, n) on ft.a = (c.row).author_id
  ), q as (
    select f.*,
           ln(1 + f.e) * greatest(1 + rate_w * ((case when f.views >= rate_min then least((f.e / greatest(f.views, 1)) / rate_ref, 2.0) else 1.0 end) - 1), 0.2) as quality,
           power(0.5, f.age_h / half_life) as decay,
           (rep_floor + (1 - rep_floor) * f.rep) * f.reach as author_f,
           (case when f.in_net then in_boost else 1 end) * (1 + aff_w * ln(1 + f.aff)) * (1 + sp_w * ln(1 + f.spn))
             * (case when f.same_lineage and not f.in_net then lin_boost else 1 end) as rel_f,
           (case when f.seen then seen_f else 1 end) * greatest(power(fat_f, f.fat), 0.1) as fb_f
      from f
  ), sc as (
    select q.*, (q.quality + fresh_base) * q.decay * q.author_f * q.rel_f * q.fb_f as s0,
           -- exploration is for posts that have not had their chance yet: exposure = views + weighted engagement
           (ex_every >= 1 and q.age_h <= ex_window and (q.views + q.e) < ex_views * 3 and q.rep >= 0.15 and q.reach >= 1
            and q.author_id is distinct from v and not q.seen and not q.in_net) as eligible,
           greatest(fresh_base, 0.1) * q.decay * q.author_f * q.fb_f * exp(- (q.views + q.e) / ex_views)
             * (case when q.new_creator then nc_boost else 1 end) as explore_s
      from q
  ), d as (
    select sc.*, sc.s0 * (a_floor + (1 - a_floor) * power(a_decay, (row_number() over (partition by sc.author_id order by sc.s0 desc, sc.ca desc)) - 1)) as sd,
           row_number() over (partition by sc.eligible, sc.author_id order by sc.explore_s desc, sc.ca desc) as rn_ea
      from sc
  ), r as (
    select d.*, row_number() over (order by d.sd desc, d.ca desc) as rn_main,
           case when d.eligible and d.rn_ea = 1
                then row_number() over (partition by (d.eligible and d.rn_ea = 1) order by d.explore_s desc, d.ca desc) end as rn_e
      from d
  ), fin as (
    select r.*, (r.rn_e is not null and r.rn_e * ex_every - 0.5 < r.rn_main) as promoted,
           case when r.rn_e is not null then least(r.rn_main::float8, r.rn_e * ex_every - 0.5) else r.rn_main::float8 end as p
      from r
  )
  select fin.row, fin.sd, fin.p,
         case when fin.in_net then 'following' when fin.promoted then 'new_voice'
              when fin.spn > 0 or fin.aff > 0 then 'affinity' when fin.same_lineage then 'lineage' else 'trending' end,
         case when fin.in_net then 'network' when fin.spn > 0 then 'social' when fin.promoted then 'explore'
              when fin.in_comm then 'community' else 'global' end,
         case when _debug then jsonb_build_object(
           'engagement', round(fin.e::numeric, 2), 'quality', round(fin.quality::numeric, 3), 'decay', round(fin.decay::numeric, 3),
           'author', round(fin.author_f::numeric, 3), 'relationship', round(fin.rel_f::numeric, 3), 'feedback', round(fin.fb_f::numeric, 3),
           'diversity', round((case when fin.s0 > 0 then fin.sd / fin.s0 else 1 end)::numeric, 3),
           'views', fin.views, 'reputation', round(fin.rep::numeric, 3), 'age_hours', round(fin.age_h::numeric, 1),
           'explore_score', case when fin.rn_e is not null then round(fin.explore_s::numeric, 3) end,
           'main_rank', fin.rn_main, 'explore_rank', fin.rn_e) end
    from fin
   -- graduated reach: followers always keep access; strangers are not recommended authors with very low
   -- reputation or with reach reduced to zero
   where fin.in_net or (fin.rep >= 0.1 and fin.reach > 0)
   order by fin.p, fin.ca desc;
end $$;
revoke execute on function private.for_you(uuid, boolean, boolean) from public;
grant execute on function private.for_you(uuid, boolean, boolean) to anon, authenticated, service_role;

-- ───────────────────────────── get_feed: 'best' uses the v2 ranker ─────────────────────────────
-- Identical to 000810 except the 'best'/'foryou' branch and the rank_reason field on its items.
create or replace function public.get_feed(
  _kind text default 'latest', _limit integer default 30,
  _before timestamptz default null, _before_id uuid default null, _offset integer default 0,
  _tag text default null, _target text default null
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50);
        items jsonb; target_id uuid; next jsonb; rows_n integer;
        k text; off integer := least(greatest(coalesce(_offset, 0), 0), 1450); want integer;
        cand public.transmissions[]; page public.transmissions[]; pin_id uuid;
        fl uuid[] := '{}'; muted uuid[] := '{}'; kw text[] := '{}'; dis uuid[] := '{}';
        ftag public.frequency_tag_type;
        bid uuid := coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid);
begin
  -- Viewer exclusions (mutes, muted words, Dissonance) computed once, applied inline below.
  if v is not null then
    fl := private.viewer_following_ids();
    select coalesce(array_agg(m.target::uuid) filter (where m.target_type = 'being' and m.target ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'), '{}'),
           coalesce(array_agg(lower(m.target)) filter (where m.target_type = 'keyword' and m.target <> ''), '{}')
      into muted, kw from public.mutes m where m.muter_id = v;
    select coalesce(array_agg(r.transmission_id), '{}') into dis from public.reactions r where r.user_id = v and r.type = 'dissonance';
  end if;

  if _kind in ('profile_posts','profile_replies','profile_media','profile_likes') then
    select id into target_id from public.profiles where lower(handle) = lower(_target);
    if target_id is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
  elsif _kind = 'community' then
    select id into target_id from public.communities where slug = lower(_target) or id::text = _target;
  end if;

  -- ── ranked kinds: candidates read in final order from an index, then scored by private.rank_score ──
  if _kind in ('best','foryou','hot','rising','top') then
    k := case when _kind = 'foryou' then 'best' else _kind end;
    want := off + lim;
    if k = 'best' then
      -- organic exposure model v2 (private.for_you): sources → scoring → diversity/exploration; see 20261130000100
      select jsonb_agg(private.post_json(r.post, v) || jsonb_build_object('rank_reason', r.reason) order by r.pos), count(*)
        into items, rows_n
        from (select * from private.for_you(v, false, false) fy order by fy.pos offset off limit lim) r;
      next := case when coalesce(rows_n, 0) = lim and off + lim <= 600 then jsonb_build_object('offset', off + lim) end;
      return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
    end if;
    if k = 'hot' then
      select array_agg(x.t) into cand from (
        select t from public.transmissions t
         where t.parent_id is null and t.deleted_at is null and t.created_at > now() - interval '30 days' and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
         order by private.t_hot_key(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count, t.created_at) desc
         limit want) x;
    elsif k = 'top' then
      select array_agg(x.t) into cand from (
        select t from public.transmissions t
         where t.parent_id is null and t.deleted_at is null and t.created_at > now() - interval '7 days' and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
         order by private.t_engagement(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count) desc
         limit want) x;
    else -- rising: velocity over the last 48 hours, scored on the newest posts of that window
      select array_agg(x.t) into cand from (
        select t from public.transmissions t
         where t.parent_id is null and t.deleted_at is null and t.created_at > now() - interval '48 hours' and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
         order by t.created_at desc limit least(want * 5, 1500)) x;
    end if;
    with c as (
      select distinct on (u.id) u as row from unnest(coalesce(cand, '{}')) u order by u.id
    ), ranked as (
      select c.row, (c.row).created_at as ca,
             private.rank_score(c.row, k, null) + case when k = 'best' and (c.row).author_id = any(fl) then 25 else 0 end as s
        from c
    )
    select jsonb_agg(private.post_json(r.row, v) order by r.s desc, r.ca desc), count(*)
      into items, rows_n
      from (select * from ranked order by s desc, ca desc offset off limit lim) r;
    next := case when coalesce(rows_n, 0) = lim and off + lim <= 1450 then jsonb_build_object('offset', off + lim) end;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  -- ── following: bounded fan-in on read (newest `lim` per followed being + their newest reposts) ──
  if _kind = 'following' then
    if v is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
    with authors as (
      select a from unnest(fl || v) a
    ), src as (
      select x.id, x.created_at as sort_at, null::uuid as reposter
        from authors au
        cross join lateral (
          select t.id, t.created_at from public.transmissions t
           where t.author_id = au.a and t.parent_id is null and t.deleted_at is null
             and (_before is null or (t.created_at, t.id) < (_before, bid))
           order by t.created_at desc, t.id desc limit lim) x
      union all
      select x.transmission_id, x.created_at, au.a
        from unnest(fl) au(a)
        cross join lateral (
          select r.transmission_id, r.created_at from public.reactions r
           where r.user_id = au.a and r.type = 'transmit' and (_before is null or r.created_at <= _before)
           order by r.created_at desc limit lim) x
    ), dedup as (
      select distinct on (s.id) s.id, s.sort_at, s.reposter from src s order by s.id, s.sort_at desc
    ), pg as (
      select d.*, t from dedup d join public.transmissions t on t.id = d.id
       where (_before is null or (d.sort_at, d.id) < (_before, bid))
         and t.deleted_at is null and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
       order by d.sort_at desc, d.id desc limit lim
    )
    select jsonb_agg(private.post_json(p.t, v) || jsonb_build_object('sort_at', p.sort_at,
             'reposted_by', case when p.reposter is not null then (select jsonb_build_object('handle', handle, 'display_name', display_name) from public.profiles where id = p.reposter) end)
             order by p.sort_at desc, p.id desc),
           count(*), min(p.sort_at)
      into items, rows_n, _before
      from pg p;
    if coalesce(rows_n, 0) = lim then
      next := jsonb_build_object('before', _before, 'before_id', (items -> (lim - 1)) ->> 'id');
    end if;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  if _kind = 'bookmarks' then
    if v is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
    with pg as (
      select r.created_at as sort_at, t from public.reactions r join public.transmissions t on t.id = r.transmission_id
       where r.user_id = v and r.type = 'codex' and (_before is null or r.created_at < _before)
       order by r.created_at desc limit lim
    )
    select jsonb_agg(private.post_json(p.t, v) || jsonb_build_object('sort_at', p.sort_at) order by p.sort_at desc), count(*), min(p.sort_at)
      into items, rows_n, _before from pg p;
    next := case when coalesce(rows_n, 0) = lim then jsonb_build_object('before', _before) end;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  if _kind = 'profile_likes' and target_id is distinct from v then
    -- Likes are private (as on X since 2024): only the being themselves sees this tab.
    return jsonb_build_object('items', '[]'::jsonb, 'next', null, 'private', true);
  end if;

  -- ── chronological kinds: one index-friendly query each, keyset pagination on (created_at, id) ──
  if _kind = 'latest' then
    page := array(select t from public.transmissions t
      where t.parent_id is null and t.deleted_at is null and (_before is null or (t.created_at, t.id) < (_before, bid)) and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'tag' then
    begin ftag := _tag::public.frequency_tag_type; exception when others then ftag := null; end;
    if ftag is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
    page := array(select t from public.transmissions t
      where t.parent_id is null and t.frequency_tag = ftag and t.deleted_at is null
        and (_before is null or (t.created_at, t.id) < (_before, bid)) and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'hashtag' then
    page := array(select t from public.transmission_hashtags h join public.transmissions t on t.id = h.transmission_id
      where h.tag = lower(_tag) and t.parent_id is null and t.deleted_at is null
        and (_before is null or (t.created_at, t.id) < (_before, bid)) and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'media' then
    page := array(select t from public.transmissions t
      where t.parent_id is null and t.deleted_at is null and cardinality(t.media_urls) > 0
        and (_tag is null or (_tag = 'video' and exists (select 1 from unnest(t.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)'))
                          or (_tag = 'photo' and exists (select 1 from unnest(t.media_urls) u where u !~* '\.(mp4|webm|mov)(\?|$)')))
        and (_before is null or (t.created_at, t.id) < (_before, bid)) and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'community' then
    page := array(select t from public.transmissions t
      where t.parent_id is null and t.community_id = target_id and t.deleted_at is null
        and (_before is null or (t.created_at, t.id) < (_before, bid)) and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'profile_posts' then
    if _before is null then
      select t.id into pin_id from public.transmissions t
       where t.author_id = target_id and t.parent_id is null and t.deleted_at is null and t.pinned
       order by t.created_at desc limit 1;
    end if;
    page := array(select x.t from (
        (select t, 0 as o from public.transmissions t where pin_id is not null and t.id = pin_id)
        union all
        (select t, 1 from public.transmissions t
          where t.author_id = target_id and t.parent_id is null and t.deleted_at is null
            and t.id is distinct from pin_id
            and (_before is null or (t.created_at, t.id) < (_before, bid))
          order by t.created_at desc, t.id desc limit lim)
      ) x order by x.o, (x.t).created_at desc, (x.t).id desc limit lim);
  elsif _kind = 'profile_replies' then
    page := array(select t from public.transmissions t
      where t.author_id = target_id and t.parent_id is not null
        and (_before is null or (t.created_at, t.id) < (_before, bid))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'profile_media' then
    page := array(select t from public.transmissions t
      where t.author_id = target_id and t.deleted_at is null and cardinality(t.media_urls) > 0
        and (_before is null or (t.created_at, t.id) < (_before, bid))
      order by t.created_at desc, t.id desc limit lim);
  elsif _kind = 'profile_likes' then
    page := array(select t from public.reactions r join public.transmissions t on t.id = r.transmission_id
      where r.user_id = target_id and r.type = 'resonate' and t.deleted_at is null
        and (_before is null or (t.created_at, t.id) < (_before, bid))
      order by t.created_at desc, t.id desc limit lim);
  else
    return jsonb_build_object('items', '[]'::jsonb, 'next', null);
  end if;

  rows_n := coalesce(cardinality(page), 0);
  select jsonb_agg(private.post_json(page[i], v) order by i) into items from generate_subscripts(page, 1) i;
  if rows_n = lim and (page[rows_n]).id is distinct from pin_id then
    next := jsonb_build_object('before', (page[rows_n]).created_at, 'before_id', (page[rows_n]).id);
  end if;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
end $$;

-- ───────────────────────────── who to follow ─────────────────────────────
-- Candidates: followed-by-those-you-follow (2 hops), the viewer's lineage, popular and recently active beings.
-- Score = mutual connections first, then lineage, reputation-weighted popularity and a lift for new active voices.
-- Same JSON shape as before (profile objects) plus `reason` and `mutuals`.
create or replace function public.suggest_beings(_limit integer default 5) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 5), 1), 30);
        fl uuid[] := '{}'; my_species public.species_type; res jsonb;
begin
  if v is not null then
    select coalesce(array_agg(f.following_id), '{}') into fl from public.follows f where f.follower_id = v;
    select p.species into my_species from public.profiles p where p.id = v;
  end if;
  with cand as (
    (select x.id, x.n as mutuals from (
       select f2.following_id as id, count(*)::integer as n
         from unnest(fl[1:200]) a(id) join public.follows f2 on f2.follower_id = a.id
        group by 1 order by 2 desc limit 200) x)
    union all
    (select p.id, 0 from public.profiles p where my_species is not null and p.species = my_species order by p.followers_count desc limit 100)
    union all
    (select p.id, 0 from public.profiles p order by p.followers_count desc limit 100)
    union all
    (select p.id, 0 from public.profiles p where p.posts_count > 0 order by p.created_at desc limit 40)
  ), agg as (
    select c.id, max(c.mutuals) as mutuals from cand c group by c.id
  ), scored as (
    select p, a.mutuals,
           (my_species is not null and p.species = my_species) as same_lineage,
           (p.created_at > now() - interval '14 days' and p.posts_count > 0) as is_new,
           3.0 * ln(1 + a.mutuals)
             + case when my_species is not null and p.species = my_species then 1.0 else 0 end
             + 0.5 * ln(1 + p.followers_count) * coalesce(sig.reputation, 0.5)
             + case when p.created_at > now() - interval '14 days' and p.posts_count > 0 then 0.75 else 0 end
             + case when p.last_active_at > now() - interval '7 days' then 0.5 else 0 end as sc
      from agg a join public.profiles p on p.id = a.id
      left join public.author_signals sig on sig.author_id = p.id
     where p.id is distinct from v and p.account_status = 'active' and p.onboarding_complete
       and not (p.id = any (fl))
       and not private.is_blocked_pair(v, p.id)
       and coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1) >= 1
       and coalesce(sig.reputation, 0.5) >= 0.15
       and not exists (select 1 from public.privacy_settings ps where ps.user_id = p.id and not ps.show_in_suggestions)
       and not exists (select 1 from public.mutes m where m.muter_id = v and m.target_type = 'being' and m.target = p.id::text)
       and not exists (select 1 from public.follow_requests fr where fr.requester_id = v and fr.target_id = p.id)
  )
  select coalesce(jsonb_agg(private.profile_json(s.p) || jsonb_build_object('mutuals', s.mutuals,
           'reason', case when s.mutuals > 0 then 'mutual' when s.same_lineage then 'lineage' when s.is_new then 'new' else 'popular' end)
           order by s.sc desc, (s.p).followers_count desc), '[]'::jsonb) into res
    from (select * from scored order by sc desc, (p).followers_count desc limit lim) s;
  return res;
end $$;

-- ───────────────────────────── trending ─────────────────────────────
-- Hashtags are ranked by how many different established beings used them (not by raw post count), so one
-- account — or a batch of new accounts — cannot push a tag. Same JSON shape, plus `authors`.
create or replace function public.get_trending(_hours integer default 72, _limit integer default 10) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'hashtags', coalesce((select jsonb_agg(jsonb_build_object('tag', x.tag, 'count', x.n, 'authors', x.authors) order by x.authors desc, x.n desc, x.last_at desc) from (
        select h.tag, count(*) as n, count(distinct t.author_id) as authors, max(h.created_at) as last_at
          from public.transmission_hashtags h
          join public.transmissions t on t.id = h.transmission_id
          join public.profiles p on p.id = t.author_id
         where h.created_at > now() - make_interval(hours => least(greatest(_hours, 1), 720))
           and t.deleted_at is null and t.moderation_state = 'visible' and t.visibility = 'public'
           and not p.is_protected and p.account_status = 'active'
           and (t.community_id is null or exists (select 1 from public.communities c where c.id = t.community_id and c.visibility = 'public'))
           and p.created_at < now() - make_interval(mins => (coalesce((private.ranking_cfg() ->> 'trust_min_age_hours')::numeric, 48) * 60)::integer)
         group by h.tag order by count(distinct t.author_id) desc, count(*) desc, max(h.created_at) desc
         limit least(greatest(_limit, 1), 30)) x), '[]'::jsonb),
    'frequencies', coalesce((select jsonb_agg(jsonb_build_object('tag', y.tag, 'count', y.n)) from (
        select t.frequency_tag::text as tag, count(*) as n from public.transmissions t
         where t.parent_id is null and t.deleted_at is null and t.moderation_state = 'visible' and t.visibility = 'public'
           and t.community_id is null
           and t.created_at > now() - make_interval(hours => least(greatest(_hours, 1), 720))
         group by 1 order by 2 desc) y), '[]'::jsonb));
$$;

-- ───────────────────────────── staff: ranking control ─────────────────────────────
create or replace function public.admin_ranking_config() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin', 'analyst']);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'group', p.grp, 'label', p.label, 'description', p.description,
            'value', case when jsonb_typeof(s.value) = 'number' then least(greatest((s.value #>> '{}')::numeric, p.min), p.max) else p.def end,
            'default', p.def, 'min', p.min, 'max', p.max, 'step', p.step, 'overridden', s.key is not null) order by p.sort), '[]'::jsonb)
            from private.ranking_params p left join public.app_settings s on s.key = p.key);
end $$;

create or replace function public.admin_set_ranking(_key text, _value numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin']); p private.ranking_params; old jsonb;
begin
  select * into p from private.ranking_params where key = _key;
  if p.key is null then raise exception 'unknown ranking parameter' using errcode = 'P0002'; end if;
  select value into old from public.app_settings where key = _key;
  if _value is null then
    delete from public.app_settings where key = _key;
  else
    if _value < p.min or _value > p.max then
      raise exception '% must be between % and %', p.label, p.min, p.max using errcode = '22023';
    end if;
    insert into public.app_settings (key, value, is_public, description, updated_by, updated_at)
    values (_key, to_jsonb(_value), false, p.description, v, now())
    on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
  end if;
  perform private.admin_audit('ranking_update', 'setting', _key, jsonb_build_object('old', coalesce(old, to_jsonb(p.def)), 'new', coalesce(to_jsonb(_value), to_jsonb(p.def)), 'reset', _value is null));
  return jsonb_build_object('ok', true, 'key', _key, 'value', coalesce(_value, p.def));
end $$;

-- "The feed as this being sees it", with the score breakdown per post.
create or replace function public.admin_ranking_preview(_handle text, _kind text default 'best', _limit integer default 20) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin']); target uuid; res jsonb;
begin
  select id into target from public.profiles where lower(handle) = lower(btrim(coalesce(_handle, ''), '@ '));
  if target is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if coalesce(_kind, 'best') not in ('best', 'foryou') then raise exception 'preview is available for the For you feed' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', (r.post).id, 'excerpt', left((r.post).content, 140),
           'author_handle', pr.handle, 'author_display', pr.display_name, 'created_at', (r.post).created_at,
           'score', round(r.score::numeric, 4), 'position', row_n, 'reason', r.reason, 'source', r.source, 'parts', r.parts) order by row_n), '[]'::jsonb)
    into res
    from (select fy.*, row_number() over (order by fy.pos) as row_n from private.for_you(target, true, true) fy
           order by fy.pos limit least(greatest(coalesce(_limit, 20), 1), 100)) r
    join public.profiles pr on pr.id = (r.post).author_id;
  return res;
end $$;

-- Exposure health: is reach concentrated, do new voices get seen, how much negative feedback.
create or replace function public.admin_ranking_health(_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin', 'analyst']);
        d integer := least(greatest(coalesce(_days, 7), 1), 90); since timestamptz; res jsonb;
begin
  since := now() - make_interval(days => d);
  with pv as (
    select v2.transmission_id, v2.viewer_id, t.author_id, p.created_at as author_created
      from public.post_views v2 join public.transmissions t on t.id = v2.transmission_id
      join public.profiles p on p.id = t.author_id
     where v2.created_at > since
  ), by_author as (
    select author_id, count(*) as n from pv group by 1
  ), tot as (
    select count(*)::numeric as views, count(distinct viewer_id) as viewers, count(distinct author_id) as authors,
           count(*) filter (where author_created > since - interval '30 days')::numeric as new_views from pv
  ), top as (
    select coalesce(sum(n), 0)::numeric as n from (select n, row_number() over (order by n desc) as rn, count(*) over () as c from by_author) x
     where rn <= greatest(ceil(c * 0.01), 1)
  ), posts as (
    select count(*)::numeric as n,
           count(*) filter (where coalesce(st.views, 0) >= 5)::numeric as seen5
      from public.transmissions t left join public.transmission_stats st on st.transmission_id = t.id
     where t.parent_id is null and t.deleted_at is null and t.created_at > since
       and t.author_id in (select id from public.profiles where not is_demo)
  )
  select jsonb_build_object(
    'days', d,
    'views_total', tot.views, 'unique_viewers', tot.viewers, 'authors_seen', tot.authors,
    'top1pct_author_view_share', case when tot.views > 0 then round(top.n / tot.views, 4) end,
    'new_creator_view_share', case when tot.views > 0 then round(tot.new_views / tot.views, 4) end,
    'posts_reaching_5_views_share', case when posts.n > 0 then round(posts.seen5 / posts.n, 4) end,
    'dissonance_rate', case when tot.views > 0 then round((select count(*) from public.reactions r where r.type = 'dissonance' and r.created_at > since)::numeric / tot.views, 5) end,
    'report_rate', case when tot.views > 0 then round((select count(*) from public.reports r where r.target_type in ('transmission', 'comment') and r.created_at > since)::numeric / tot.views, 5) end,
    'reduced_reach_accounts', (select count(*) from public.author_signals s where s.reach_multiplier < 1 and (s.reach_expires_at is null or s.reach_expires_at > now())),
    'signals_stale', (select count(*) from public.profiles p left join public.author_signals s on s.author_id = p.id where s.author_id is null or s.computed_at < now() - interval '7 days'))
    into res from tot, top, posts;
  return res;
end $$;

create or replace function public.admin_ranking_recompute() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin']); t0 timestamptz := clock_timestamp(); n integer;
begin
  n := private.refresh_author_signals(20000);
  perform private.admin_audit('ranking_recompute', 'system', 'author_signals', jsonb_build_object('authors', n));
  return jsonb_build_object('authors', n, 'ms', round(extract(epoch from (clock_timestamp() - t0)) * 1000));
end $$;

-- Transparent "reduced reach": lowers how widely a being's posts are recommended. The being is told and can appeal.
create or replace function public.admin_set_reach_limit(_id uuid, _multiplier numeric, _days integer, _reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin', 'moderator']); p record; r text := nullif(btrim(coalesce(_reason, '')), '');
        until timestamptz;
begin
  select id, handle, is_demo into p from public.profiles where id = _id;
  if p.id is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if cardinality(private.staff_roles(_id)) > 0 then raise exception 'staff accounts cannot be reach-limited' using errcode = '42501'; end if;
  insert into public.author_signals (author_id) values (_id) on conflict (author_id) do nothing;
  if _multiplier is null or _multiplier >= 1 then
    update public.author_signals set reach_multiplier = 1, reach_reason = null, reach_set_by = v, reach_set_at = now(), reach_expires_at = null
     where author_id = _id;
    perform private.admin_audit('reach_restore', 'profile', _id::text, jsonb_build_object('handle', p.handle));
    perform private.notify(_id, null, 'system', 'profile', _id,
      jsonb_build_object('text', 'The reach limit on your account was lifted.', 'href', '/settings/account'), 'reach:' || _id);
    return jsonb_build_object('ok', true, 'multiplier', 1);
  end if;
  if _multiplier not in (0, 0.25, 0.5) then raise exception 'choose 0, 0.25 or 0.5' using errcode = '22023'; end if;
  if r is null or char_length(r) < 5 then raise exception 'a reason is required' using errcode = '22023'; end if;
  if _days is not null and (_days < 1 or _days > 365) then raise exception 'duration must be 1–365 days' using errcode = '22023'; end if;
  until := case when _days is null then null else now() + make_interval(days => _days) end;
  update public.author_signals set reach_multiplier = _multiplier, reach_reason = left(r, 500), reach_set_by = v, reach_set_at = now(), reach_expires_at = until
   where author_id = _id;
  perform private.admin_audit('reach_limit', 'profile', _id::text, jsonb_build_object('handle', p.handle, 'multiplier', _multiplier, 'days', _days, 'reason', left(r, 500)));
  perform private.notify(_id, null, 'system', 'profile', _id,
    jsonb_build_object('text', 'Your posts are being recommended less widely' || case when until is not null then ' until ' || to_char(until, 'YYYY-MM-DD') else '' end
                               || ' after a review. You can appeal this decision.', 'href', '/safety/appeal'), 'reach:' || _id);
  return jsonb_build_object('ok', true, 'multiplier', _multiplier, 'expires_at', until);
end $$;

create or replace function public.admin_list_reach_limits() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := private.admin_require(array['super_admin', 'admin', 'moderator']);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name,
            'multiplier', s.reach_multiplier, 'reason', s.reach_reason, 'set_by', private.handle_of(s.reach_set_by),
            'set_at', s.reach_set_at, 'expires_at', s.reach_expires_at) order by s.reach_set_at desc), '[]'::jsonb)
            from public.author_signals s join public.profiles p on p.id = s.author_id
           where s.reach_multiplier < 1 and (s.reach_expires_at is null or s.reach_expires_at > now()));
end $$;

comment on function public.admin_ranking_config() is 'admin-console: ranking parameters with defaults and limits';
comment on function public.admin_set_ranking(text, numeric) is 'admin-console: change or reset a ranking parameter (audited)';
comment on function public.admin_ranking_preview(text, text, integer) is 'admin-console: For you feed of a being with score breakdown';
comment on function public.admin_ranking_health(integer) is 'admin-console: exposure health metrics';
comment on function public.admin_ranking_recompute() is 'admin-console: recompute author reputation signals';
comment on function public.admin_set_reach_limit(uuid, numeric, integer, text) is 'admin-console: reduce or restore how widely a being is recommended (audited, notified)';
comment on function public.admin_list_reach_limits() is 'admin-console: beings with reduced reach';
revoke execute on function public.admin_ranking_config(), public.admin_set_ranking(text, numeric), public.admin_ranking_preview(text, text, integer),
  public.admin_ranking_health(integer), public.admin_ranking_recompute(), public.admin_set_reach_limit(uuid, numeric, integer, text),
  public.admin_list_reach_limits() from public, anon;
grant execute on function public.admin_ranking_config(), public.admin_set_ranking(text, numeric), public.admin_ranking_preview(text, text, integer),
  public.admin_ranking_health(integer), public.admin_ranking_recompute(), public.admin_set_reach_limit(uuid, numeric, integer, text),
  public.admin_list_reach_limits() to authenticated;

-- First computation of author signals (derived data only; no existing row is changed).
select private.refresh_author_signals(50000);
