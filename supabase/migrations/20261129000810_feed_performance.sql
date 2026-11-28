-- 000810 — Feed, search and realtime performance (phase A, backward compatible; no existing data changes).
-- Load tests (docs/reports/performance.md) and the architecture review (docs/reports/architecture-review.md)
-- found the read path CPU-bound: the transmissions/follows RLS policies called 2–3 SECURITY DEFINER functions
-- per row; ranked feeds re-scored the 1,500 newest posts per call; the following feed read followees' whole
-- history; profile_likes/hashtag/media/tag feeds scanned the table; search ranked every match; post_json counted
-- post_views per post; and unfiltered postgres_changes subscriptions made Realtime run RLS per client per insert.
-- This migration keeps every RPC signature and JSON shape and:
--   * rewrites the two hot RLS policies with identical semantics: follow/block sets are computed once per
--     query (InitPlan arrays) and the protected-author test is an inlined EXISTS on the world-readable profiles;
--   * adds ranking keys whose order equals private.rank_score, with partial indexes ('best'/'hot'/'top');
--   * gives every get_feed kind its own index-friendly query (bounded per-author fan-in for 'following');
--   * bounds search to the newest 300 full-text matches (prefix match on the last word) and adds 'suggest';
--   * keeps per-post view counts in public.transmission_stats (maintained by trigger, backfilled here);
--   * publishes lightweight broadcasts for new public posts (topic feed:public) and new DMs (topic user:<uid>).

-- ───────────────────────────── RLS helpers ─────────────────────────────
create or replace function private.viewer_following_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(f.following_id), '{}') from public.follows f where f.follower_id = (select auth.uid());
$$;
create or replace function private.viewer_block_ids() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x), '{}') from (
    select b.blocked_id as x from public.blocks b where b.blocker_id = (select auth.uid())
    union
    select b.blocker_id from public.blocks b where b.blocked_id = (select auth.uid())) s;
$$;
revoke execute on function private.viewer_following_ids(), private.viewer_block_ids() from public;
grant execute on function private.viewer_following_ids(), private.viewer_block_ids() to anon, authenticated, service_role;

create index if not exists idx_profiles_protected on public.profiles (id) where is_protected;
-- handle prefix search (LIKE 'abc%' needs pattern ops under a non-C collation)
create index if not exists idx_profiles_handle_lower_pattern on public.profiles (lower(handle) text_pattern_ops);

-- Same rule as 000300, evaluated set-wise.
drop policy if exists "transmissions: visible to viewer" on public.transmissions;
create policy "transmissions: visible to viewer" on public.transmissions for select to anon, authenticated using (
  author_id = (select auth.uid())
  or (
    moderation_state = 'visible'
    and (expires_at is null or expires_at > now())
    and (community_id is null or private.community_readable(community_id))
    and (
      (visibility = 'public' and not exists (select 1 from public.profiles p where p.id = root_author_id and p.is_protected))
      or root_author_id = (select auth.uid())
      or root_author_id = any ((select private.viewer_following_ids())::uuid[])
    )
    and not (author_id = any ((select private.viewer_block_ids())::uuid[]))
  )
);

drop policy if exists "follows: social graph" on public.follows;
create policy "follows: social graph" on public.follows for select to anon, authenticated using (
  follower_id = (select auth.uid()) or following_id = (select auth.uid())
  or not exists (select 1 from public.profiles p where p.id in (follower_id, following_id) and p.is_protected)
  or following_id = any ((select private.viewer_following_ids())::uuid[])
  or follower_id = any ((select private.viewer_following_ids())::uuid[])
);

-- ───────────────────────────── ranking keys ─────────────────────────────
create or replace function private.epoch_hours(_ts timestamptz) returns double precision
language sql immutable parallel safe set search_path = '' as $$
  select extract(epoch from _ts)::double precision / 3600.0;
$$;

-- Same weights as private.rank_score.
create or replace function private.t_engagement(_r integer, _a integer, _tr integer, _cx integer, _rc integer, _d integer)
returns double precision language sql immutable parallel safe set search_path = '' as $$
  select (coalesce(_r, 0) + coalesce(_a, 0) * 1.5 + coalesce(_tr, 0) * 2.0 + coalesce(_cx, 0) * 1.0
          + coalesce(_rc, 0) * 1.5 - coalesce(_d, 0) * 2.0)::double precision;
$$;

-- 'best' without the follow boost: eng * 0.5^(age_h/18) orders exactly like log2(eng) + created_h/18 for eng > 0;
-- posts with eng <= 0 score <= 0 and sort below, newest first.
create or replace function private.t_best_key(_r integer, _a integer, _tr integer, _cx integer, _rc integer, _d integer, _ca timestamptz)
returns double precision language sql immutable parallel safe set search_path = '' as $$
  select case when private.t_engagement(_r, _a, _tr, _cx, _rc, _d) > 0
              then ln(private.t_engagement(_r, _a, _tr, _cx, _rc, _d)) / ln(2.0) + private.epoch_hours(_ca) / 18.0
              else private.epoch_hours(_ca) / 18.0 - 1e7 end;
$$;

-- 'hot': sign(eng) * log10(max(|eng|, 1)) - age_h/12  orders like  the same + created_h/12.
create or replace function private.t_hot_key(_r integer, _a integer, _tr integer, _cx integer, _rc integer, _d integer, _ca timestamptz)
returns double precision language sql immutable parallel safe set search_path = '' as $$
  select sign(private.t_engagement(_r, _a, _tr, _cx, _rc, _d)) * log(greatest(abs(private.t_engagement(_r, _a, _tr, _cx, _rc, _d)), 1))
         + private.epoch_hours(_ca) / 12.0;
$$;

create index if not exists idx_transmissions_best_key on public.transmissions
  (private.t_best_key(resonate_count, activate_count, transmit_count, codex_count, reply_count, dissonance_count, created_at) desc)
  where parent_id is null and deleted_at is null;
create index if not exists idx_transmissions_hot_key on public.transmissions
  (private.t_hot_key(resonate_count, activate_count, transmit_count, codex_count, reply_count, dissonance_count, created_at) desc)
  where parent_id is null and deleted_at is null;
create index if not exists idx_transmissions_top_key on public.transmissions
  (private.t_engagement(resonate_count, activate_count, transmit_count, codex_count, reply_count, dissonance_count) desc)
  where parent_id is null and deleted_at is null;
create index if not exists idx_transmissions_author_posts on public.transmissions (author_id, created_at desc, id desc)
  where parent_id is null;
create index if not exists idx_transmissions_community_feed on public.transmissions (community_id, created_at desc, id desc)
  where parent_id is null and community_id is not null;
create index if not exists idx_transmissions_media_feed on public.transmissions (created_at desc, id desc)
  where parent_id is null and deleted_at is null and cardinality(media_urls) > 0;
create index if not exists idx_transmissions_bursts on public.transmissions (created_at desc)
  where is_burst and parent_id is null and deleted_at is null;

-- ───────────────────────────── view counts ─────────────────────────────
create table if not exists public.transmission_stats (
  transmission_id uuid primary key references public.transmissions(id) on delete cascade,
  views bigint not null default 0
);
alter table public.transmission_stats enable row level security;
revoke all on public.transmission_stats from anon, authenticated;
-- (no policies: read through post_json / post_view_count only)

create or replace function private.post_views_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.transmission_stats as s (transmission_id, views) values (new.transmission_id, 1)
      on conflict (transmission_id) do update set views = s.views + 1;
  elsif tg_op = 'DELETE' then
    update public.transmission_stats set views = greatest(views - 1, 0) where transmission_id = old.transmission_id;
  end if;
  return null;
end $$;
drop trigger if exists post_views_count on public.post_views;
create trigger post_views_count after insert or delete on public.post_views
  for each row execute function private.post_views_count();

-- Backfill from the existing rows (post_views itself is not modified).
insert into public.transmission_stats (transmission_id, views)
select v.transmission_id, count(*) from public.post_views v group by v.transmission_id
on conflict (transmission_id) do update set views = excluded.views;


-- post_json: identical to 000400 except views come from transmission_stats.
create or replace function private.post_json(t public.transmissions, _viewer uuid, _depth integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles; q public.transmissions; c record; mine jsonb; lp public.link_previews; res jsonb;
begin
  if t.id is null then return null; end if;
  select * into a from public.profiles where id = t.author_id;
  select null::uuid as id, null::text as slug, null::text as name, null::text as accent into c;
  if t.community_id is not null then select id, slug, name, accent into c from public.communities where id = t.community_id; end if;
  if _viewer is not null then
    select coalesce(jsonb_object_agg(r.type, coalesce(r.variant, 'on')), '{}'::jsonb) into mine
      from public.reactions r where r.user_id = _viewer and r.transmission_id = t.id;
  end if;
  if t.link_url is not null then
    select * into lp from public.link_previews
     where url_hash = encode(extensions.digest(t.link_url, 'sha256'), 'hex') and status = 'ok';
  end if;
  res := jsonb_build_object(
    'id', t.id, 'author', private.profile_json(a), 'author_id', t.author_id,
    'content', case when t.deleted_at is not null then '' else t.content end,
    'media_urls', case when t.deleted_at is not null then '[]'::jsonb else to_jsonb(coalesce(t.media_urls, '{}')) end,
    'frequency_tag', t.frequency_tag, 'parent_id', t.parent_id, 'root_id', t.root_id, 'visibility', t.visibility,
    'post_type', t.post_type, 'link_url', case when t.deleted_at is not null then null else t.link_url end,
    'link_preview', case when lp.title is not null or lp.image_url is not null then jsonb_build_object('title', lp.title, 'description', lp.description, 'image_url', lp.image_url, 'site_name', lp.site_name) end,
    'is_burst', t.is_burst, 'expires_at', t.expires_at, 'pinned', t.pinned,
    'created_at', t.created_at, 'edited_at', t.edited_at, 'deleted', t.deleted_at is not null,
    'moderation_state', t.moderation_state,
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count,
                                 'codex', t.codex_count, 'replies', t.reply_count, 'views', coalesce((select s.views from public.transmission_stats s where s.transmission_id = t.id), 0),
                                 'dissonance', case when t.author_id = _viewer then t.dissonance_count end),
    'community', case when c.id is not null then jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'accent', c.accent) end,
    'viewer', coalesce(mine, '{}'::jsonb),
    'poll', private.poll_json(t.id, _viewer));
  if t.quote_of is not null and _depth = 0 then
    if private.can_view_transmission(t.quote_of, _viewer) then select * into q from public.transmissions where id = t.quote_of; end if;
    res := res || jsonb_build_object('quote', case when q.id is null then jsonb_build_object('unavailable', true) else private.post_json(q, _viewer, 1) end);
  end if;
  return res;
end $$;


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

-- Ids of the newest full-text matches (owner context so the GIN / created_at indexes are usable; ids only —
-- callers read the rows under RLS). Not exposed through the API (schema private).
create or replace function private.search_post_ids(_tsq tsquery, _cap integer) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare cap integer := least(greatest(coalesce(_cap, 1000), 1), 2000); n integer; ids uuid[];  -- cap: newest matches returned
        seq text := current_setting('enable_seqscan'); idx text := current_setting('enable_indexscan'); bmp text := current_setting('enable_bitmapscan');
begin
  -- Prefix queries ('frequ:*') defeat the planner's selectivity estimate, so the plan is chosen explicitly:
  -- a capped probe through the GIN index tells rare from common terms.
  -- Up to 20,000 matches are fetched and sorted (cheap); only denser terms walk the newest posts, where
  -- 1,000 matches are found after a short scan.
  perform set_config('enable_seqscan', 'off', true);
  select count(*) into n from (select 1 from public.transmissions t where t.search_tsv @@ _tsq limit 20000) p;
  if n < 20000 then
    -- rare: every match through the GIN index, newest first
    perform set_config('enable_indexscan', 'off', true);
    select coalesce(array_agg(x.id), '{}') into ids from (
      select t.id from public.transmissions t
       where t.search_tsv @@ _tsq and t.deleted_at is null and t.moderation_state = 'visible'
       order by t.created_at desc limit cap) x;
  else
    -- common: walk the newest posts and stop after `cap` matches
    perform set_config('enable_bitmapscan', 'off', true);
    select coalesce(array_agg(x.id), '{}') into ids from (
      select t.id from public.transmissions t
       where t.search_tsv @@ _tsq and t.deleted_at is null and t.moderation_state = 'visible'
       order by t.created_at desc limit cap) x;
  end if;
  perform set_config('enable_seqscan', seq, true);
  perform set_config('enable_indexscan', idx, true);
  perform set_config('enable_bitmapscan', bmp, true);
  return ids;
end $$;
revoke execute on function private.search_post_ids(tsquery, integer) from public;
grant execute on function private.search_post_ids(tsquery, integer) to anon, authenticated, service_role;

create or replace function public.search(_q text, _kind text default 'all', _limit integer default 20) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); q text := btrim(coalesce(_q, '')); lim integer := least(greatest(_limit, 1), 50);
        beings jsonb := '[]'; posts jsonb := '[]'; tags jsonb := '[]'; comms jsonb := '[]'; tsq tsquery;
        words text[]; lastw text; qh text;
begin
  if char_length(q) < 1 then return jsonb_build_object('beings', beings, 'posts', posts, 'tags', tags, 'communities', comms); end if;
  q := left(q, 100);
  qh := replace(replace(btrim(q, '@'), '%', ''), '_', '\_');
  if _kind in ('all','beings','suggest') then
    -- handle prefix matches first (btree on lower(handle)), then substring matches (trigram), bounded.
    select coalesce(jsonb_agg(private.pj(x.id)), '[]') into beings from (
      select c.id from (
        (select p.id, p.handle, p.followers_count from public.profiles p
          where lower(p.handle) like lower(qh) || '%' order by lower(p.handle) limit 100)
        union
        (select p.id, p.handle, p.followers_count from public.profiles p
          where p.handle ilike '%' || qh || '%' or p.display_name ilike '%' || replace(q, '%', '') || '%' limit 200)
      ) c
       where not private.is_blocked_pair(v, c.id)
         and (c.id = v or not private.hidden_from_search(c.id))
       order by (lower(c.handle) = lower(btrim(q, '@'))) desc, (lower(c.handle) like lower(qh) || '%') desc,
                extensions.similarity(c.handle, btrim(q, '@')) desc, c.followers_count desc
       limit lim) x;
  end if;
  if _kind in ('all','posts') then
    -- full-text: every word must match; the last word also matches as a prefix (typing "frequ" finds "frequency").
    words := array(select w from regexp_split_to_table(q, '\s+') w where w <> '');
    lastw := words[cardinality(words)];
    begin
      tsq := websearch_to_tsquery('simple', array_to_string(words[1:cardinality(words) - 1], ' '));
      if lastw is not null and char_length(regexp_replace(lastw, '[^[:alnum:]]', '', 'g')) > 0 then
        tsq := case when tsq is null or tsq::text = '' then to_tsquery('simple', quote_literal(lastw) || ':*')
                    else tsq && to_tsquery('simple', quote_literal(lastw) || ':*') end;
      end if;
    exception when others then tsq := plainto_tsquery('simple', q);
    end;
    if tsq is not null and tsq::text <> '' then
      -- `@@` is not leakproof, so under RLS Postgres cannot use the full-text index (every row would be policy-
      -- checked and matched). private.search_post_ids finds the ids of the newest 1,000 matches through the index
      -- as the owner; the rows are then read here under RLS (visibility applied per viewer) and ranked.
      select coalesce(jsonb_agg(private.post_json(x.t, v)), '[]') into posts from (
        select c.t from (
          select t from public.transmissions t
           where t.id = any (private.search_post_ids(tsq, 1000))
             and not private.hidden_for_viewer(t, v)
           order by t.created_at desc limit 300) c
         order by ts_rank((c.t).search_tsv, tsq) desc, (c.t).created_at desc limit lim) x;
    end if;
  end if;
  if _kind in ('all','tags','suggest') then
    select coalesce(jsonb_agg(jsonb_build_object('tag', x.tag, 'count', x.n)), '[]') into tags from (
      select h.tag, count(*) n from public.transmission_hashtags h where h.tag like replace(replace(lower(btrim(q, '#')), '%', ''), '_', '\_') || '%'
       group by h.tag order by count(*) desc limit lim) x;
  end if;
  if _kind in ('all','communities','suggest') then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into comms from (
      select c.id, c.slug, c.name, c.description, c.topic, c.visibility, c.accent, c.avatar_url, c.member_count
        from public.communities c
       where c.status = 'active' and (c.name ilike '%' || replace(q, '%', '') || '%' or c.slug ilike '%' || replace(q, '%', '') || '%' or c.topic ilike '%' || replace(q, '%', '') || '%')
       order by c.member_count desc limit lim) x;
  end if;
  return jsonb_build_object('beings', beings, 'posts', posts, 'tags', tags, 'communities', comms);
end $$;

-- ───────────────────────────── realtime broadcasts ─────────────────────────────
-- New public top-level posts → public topic feed:public (id + author only; content is fetched through RLS).
create or replace function private.broadcast_new_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is null and new.visibility = 'public' and new.moderation_state = 'visible'
     and new.expires_at is null and new.deleted_at is null
     and not exists (select 1 from public.profiles p where p.id = new.author_id and p.is_protected)
     and (new.community_id is null or exists (select 1 from public.communities c where c.id = new.community_id and c.visibility = 'public' and c.status = 'active'))
     and to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    -- realtime.send is best-effort by design (it turns its own errors into warnings), so a post never fails here.
    perform realtime.send(jsonb_build_object('id', new.id, 'author_id', new.author_id), 'new_post', 'feed:public', false);
  end if;
  return null;
end $$;
drop trigger if exists transmissions_broadcast_new_post on public.transmissions;
create trigger transmissions_broadcast_new_post after insert on public.transmissions
  for each row execute function private.broadcast_new_post();

-- New DMs → private topic user:<member id> for every conversation member (no ciphertext in the payload).
create or replace function private.broadcast_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return null; end if;
  -- members who declined the request get no signal (they cannot read the conversation's new messages anyway)
  for m in select cm.user_id from public.conversation_members cm
            where cm.conversation_id = new.conversation_id and cm.request_state is distinct from 'declined' loop
    perform realtime.send(jsonb_build_object('conversation_id', new.conversation_id, 'message_id', new.id, 'sender_id', new.sender_id),
                          'message', 'user:' || m::text, true);
  end loop;
  return null;
end $$;
drop trigger if exists messages_broadcast_new_message on public.messages;
create trigger messages_broadcast_new_message after insert on public.messages
  for each row execute function private.broadcast_new_message();

do $$
begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "user topic: own inbox" on realtime.messages;
    create policy "user topic: own inbox" on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and (select realtime.topic()) = 'user:' || (select auth.uid())::text);
  end if;
end $$;
