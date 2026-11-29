-- Rollback of 20261130000100: restores get_feed (000810), suggest_beings and get_trending (000400); removes the
-- ranker, its triggers and staff RPCs. Derived tables (author_signals, ranking parameters) are dropped — they
-- hold no user content. ranking.* overrides in app_settings are removed.
drop trigger if exists author_signals_on_activity on public.user_activity_days;
drop trigger if exists author_signals_on_block on public.blocks;
drop trigger if exists author_signals_on_moderation on public.transmissions;
drop trigger if exists reactions_young_eng on public.reactions;
drop function if exists public.admin_ranking_config();
drop function if exists public.admin_set_ranking(text, numeric);
drop function if exists public.admin_ranking_preview(text, text, integer);
drop function if exists public.admin_ranking_health(integer);
drop function if exists public.admin_ranking_recompute();
drop function if exists public.admin_set_reach_limit(uuid, numeric, integer, text);
drop function if exists public.admin_list_reach_limits();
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
      select array_agg(x.t) into cand from (
        (select t from public.transmissions t
          where t.parent_id is null and t.deleted_at is null and t.created_at > now() - interval '30 days' and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
          order by private.t_best_key(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count, t.created_at) desc
          limit want)
        union all
        -- relationship boost candidates: up to 10 posts per followed being from the last 7 days, newest 200
        (select y.t from (
           select z.t from unnest(fl) a(id)
           cross join lateral (
             select t from public.transmissions t
              where t.author_id = a.id and t.parent_id is null and t.deleted_at is null
                and t.created_at > now() - interval '7 days' and not (v is not null and t.author_id <> v and (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
              order by t.created_at desc limit 10) z) y
         order by (y.t).created_at desc limit 200)
      ) x;
    elsif k = 'hot' then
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

create or replace function public.suggest_beings(_limit integer default 5) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as v),
  mine as (select p.species from public.profiles p, me where p.id = me.v)
  select coalesce(jsonb_agg(private.profile_json(s.p)), '[]'::jsonb) from (
    select p from public.profiles p, me
     where p.id is distinct from me.v and p.account_status = 'active'
       and not private.follows(me.v, p.id) and not private.is_blocked_pair(me.v, p.id)
       and not exists (select 1 from public.privacy_settings ps where ps.user_id = p.id and not ps.show_in_suggestions)
     order by (p.species is not distinct from (select species from mine)) desc, p.followers_count desc, p.created_at desc
     limit least(greatest(_limit, 1), 30)
  ) s;
$$;

-- restored from 20261129000400
create or replace function public.get_trending(_hours integer default 72, _limit integer default 10) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'hashtags', coalesce((select jsonb_agg(jsonb_build_object('tag', tag, 'count', n)) from (
        select h.tag, count(*) n from public.transmission_hashtags h
         where h.created_at > now() - make_interval(hours => least(greatest(_hours, 1), 720))
         group by h.tag order by count(*) desc, max(h.created_at) desc limit least(greatest(_limit, 1), 30)) x), '[]'::jsonb),
    'frequencies', coalesce((select jsonb_agg(jsonb_build_object('tag', tag, 'count', n)) from (
        select t.frequency_tag::text as tag, count(*) n from public.transmissions t
         where t.parent_id is null and t.created_at > now() - make_interval(hours => least(greatest(_hours, 1), 720))
         group by 1 order by 2 desc) y), '[]'::jsonb));
$$;

drop function if exists private.for_you(uuid, boolean, boolean);
drop function if exists private.post_signals(uuid[]);
drop function if exists private.viewer_context(uuid);
drop function if exists private.reactions_young_eng();
drop function if exists private.author_signals_touch();
drop function if exists private.refresh_author_signals(integer);
drop function if exists private.compute_reputation(uuid);
drop function if exists private.ranking_cfg();
delete from public.app_settings where key like 'ranking.%';
drop table if exists public.author_signals;
drop table if exists private.ranking_params;
alter table public.transmission_stats drop column if exists young_eng;
drop index if exists public.idx_mutes_being_target;
drop index if exists public.idx_post_views_viewer_recent;
drop index if exists public.idx_post_views_created;
drop index if exists public.idx_profiles_followers;
drop index if exists public.idx_profiles_species_followers;
