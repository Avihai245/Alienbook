-- Rollback of 000810: restores the 000300 policies and the 000400 get_feed / search / post_json, and removes
-- the ranking keys, indexes, view-count table/trigger and realtime broadcast triggers. No existing data changes
-- (transmission_stats only holds counts derived from post_views, which is untouched).
drop trigger if exists transmissions_broadcast_new_post on public.transmissions;
drop trigger if exists messages_broadcast_new_message on public.messages;
drop function if exists private.broadcast_new_post();
drop function if exists private.broadcast_new_message();
do $$ begin
  if to_regclass('realtime.messages') is not null then drop policy if exists "user topic: own inbox" on realtime.messages; end if;
end $$;

drop policy if exists "transmissions: visible to viewer" on public.transmissions;
create policy "transmissions: visible to viewer" on public.transmissions for select to anon, authenticated using (
  author_id = (select auth.uid())
  or (
    moderation_state = 'visible'
    and (expires_at is null or expires_at > now())
    and (community_id is null or private.community_readable(community_id))
    and (
      (visibility = 'public' and not private.author_is_protected(root_author_id))
      or root_author_id = (select auth.uid())
      or private.viewer_follows(root_author_id)
    )
    and not private.viewer_blocked_with(author_id)
  )
);
drop policy if exists "follows: social graph" on public.follows;
create policy "follows: social graph" on public.follows for select to anon, authenticated using (
  (not private.author_is_protected(following_id) and not private.author_is_protected(follower_id))
  or follower_id = (select auth.uid()) or following_id = (select auth.uid())
  or private.viewer_follows(following_id) or private.viewer_follows(follower_id)
);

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
                                 'codex', t.codex_count, 'replies', t.reply_count, 'views', public.post_view_count(t.id),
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
begin
  if _kind in ('profile_posts','profile_replies','profile_media','profile_likes') then
    select id into target_id from public.profiles where lower(handle) = lower(_target);
    if target_id is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
  elsif _kind = 'community' then
    select id into target_id from public.communities where slug = lower(_target) or id::text = _target;
  end if;

  if _kind in ('best','foryou','hot','rising','top') then
    with cand as (
      select t as row, t.created_at as ca from public.transmissions t
       where t.parent_id is null and t.deleted_at is null
         and t.created_at > now() - case when _kind = 'top' then interval '7 days' else interval '30 days' end
         and not private.hidden_for_viewer(t, v)
       order by t.created_at desc limit 1500
    ), ranked as (
      select c.row, c.ca, private.rank_score(c.row, case when _kind = 'foryou' then 'best' else _kind end, v) as s from cand c
    )
    select jsonb_agg(private.post_json(r.row, v) order by r.s desc, r.ca desc), count(*)
      into items, rows_n
      from (select * from ranked order by s desc, ca desc offset greatest(_offset, 0) limit lim) r;
    next := case when coalesce(rows_n, 0) = lim then jsonb_build_object('offset', greatest(_offset, 0) + lim) end;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  if _kind = 'following' then
    with src as (
      select t.id, t.created_at as sort_at, null::uuid as reposter from public.transmissions t
       where t.parent_id is null and t.deleted_at is null
         and (t.author_id = v or t.author_id in (select f.following_id from public.follows f where f.follower_id = v))
      union all
      select r.transmission_id, r.created_at, r.user_id from public.reactions r
       where r.type = 'transmit' and r.user_id in (select f.following_id from public.follows f where f.follower_id = v)
    ), dedup as (
      select distinct on (s.id) s.id, s.sort_at, s.reposter from src s order by s.id, s.sort_at desc
    ), page as (
      select d.*, t from dedup d join public.transmissions t on t.id = d.id
       where (_before is null or (d.sort_at, d.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
         and not private.hidden_for_viewer(t, v)
       order by d.sort_at desc, d.id desc limit lim
    )
    select jsonb_agg(private.post_json(p.t, v) || jsonb_build_object('sort_at', p.sort_at,
             'reposted_by', case when p.reposter is not null then (select jsonb_build_object('handle', handle, 'display_name', display_name) from public.profiles where id = p.reposter) end)
             order by p.sort_at desc, p.id desc),
           count(*), min(p.sort_at)
      into items, rows_n, _before
      from page p;
    if coalesce(rows_n, 0) = lim then
      next := jsonb_build_object('before', _before, 'before_id', (items -> (lim - 1)) ->> 'id');
    end if;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  if _kind = 'bookmarks' then
    if v is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
    with page as (
      select r.created_at as sort_at, t from public.reactions r join public.transmissions t on t.id = r.transmission_id
       where r.user_id = v and r.type = 'codex' and (_before is null or r.created_at < _before)
       order by r.created_at desc limit lim
    )
    select jsonb_agg(private.post_json(p.t, v) || jsonb_build_object('sort_at', p.sort_at) order by p.sort_at desc), count(*), min(p.sort_at)
      into items, rows_n, _before from page p;
    next := case when coalesce(rows_n, 0) = lim then jsonb_build_object('before', _before) end;
    return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
  end if;

  if _kind = 'profile_likes' and target_id is distinct from v then
    -- Likes are private (as on X since 2024): only the being themselves sees this tab.
    return jsonb_build_object('items', '[]'::jsonb, 'next', null, 'private', true);
  end if;

  -- Chronological feeds with keyset pagination on (created_at, id).
  with page as (
    select t from public.transmissions t
     where
       case _kind
         when 'latest' then t.parent_id is null
         when 'tag' then t.parent_id is null and t.frequency_tag::text = _tag
         when 'hashtag' then t.parent_id is null and exists (select 1 from public.transmission_hashtags h where h.transmission_id = t.id and h.tag = lower(_tag))
         when 'media' then t.parent_id is null and coalesce(array_length(t.media_urls, 1), 0) > 0
                           and (_tag is null or (_tag = 'video' and exists (select 1 from unnest(t.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)'))
                                             or (_tag = 'photo' and exists (select 1 from unnest(t.media_urls) u where u !~* '\.(mp4|webm|mov)(\?|$)')))
         when 'community' then t.parent_id is null and t.community_id = target_id
         when 'profile_posts' then t.parent_id is null and t.author_id = target_id
         when 'profile_replies' then t.parent_id is not null and t.author_id = target_id
         when 'profile_media' then t.author_id = target_id and coalesce(array_length(t.media_urls, 1), 0) > 0
         when 'profile_likes' then exists (select 1 from public.reactions r where r.user_id = target_id and r.type = 'resonate' and r.transmission_id = t.id)
         else false
       end
       and (t.deleted_at is null or _kind = 'profile_replies')
       and (_before is null or (t.created_at, t.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and (_kind like 'profile_%' or not private.hidden_for_viewer(t, v))
     order by case when _kind = 'profile_posts' and _before is null then t.pinned else false end desc, t.created_at desc, t.id desc
     limit lim
  )
  select jsonb_agg(private.post_json(p.t, v)), count(*) into items, rows_n from page p;
  if coalesce(rows_n, 0) = lim then
    select jsonb_build_object('before', min((x ->> 'created_at')::timestamptz),
                              'before_id', (array_agg(x ->> 'id' order by (x ->> 'created_at')::timestamptz asc, x ->> 'id' asc))[1])
      into next from jsonb_array_elements(items) x where not coalesce((x ->> 'pinned')::boolean, false) or _kind <> 'profile_posts';
  end if;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
end $$;

create or replace function public.search(_q text, _kind text default 'all', _limit integer default 20) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); q text := btrim(coalesce(_q, '')); lim integer := least(greatest(_limit, 1), 50);
        beings jsonb := '[]'; posts jsonb := '[]'; tags jsonb := '[]'; comms jsonb := '[]'; tsq tsquery;
begin
  if char_length(q) < 1 then return jsonb_build_object('beings', beings, 'posts', posts, 'tags', tags, 'communities', comms); end if;
  q := left(q, 100);
  if _kind in ('all','beings') then
    select coalesce(jsonb_agg(private.pj(x.id)), '[]') into beings from (
      select p.id from public.profiles p
       where (p.handle ilike '%' || replace(btrim(q, '@'), '%', '') || '%' or p.display_name ilike '%' || replace(q, '%', '') || '%')
         and not private.is_blocked_pair(v, p.id)
         and (p.id = v or not private.hidden_from_search(p.id))
       order by (lower(p.handle) = lower(btrim(q, '@'))) desc, extensions.similarity(p.handle, btrim(q, '@')) desc, p.followers_count desc
       limit lim) x;
  end if;
  if _kind in ('all','posts') then
    begin tsq := websearch_to_tsquery('simple', q); exception when others then tsq := plainto_tsquery('simple', q); end;
    select coalesce(jsonb_agg(private.post_json(x.t, v)), '[]') into posts from (
      select t from public.transmissions t
       where t.deleted_at is null and (t.search_tsv @@ tsq or t.content ilike '%' || replace(q, '%', '') || '%')
         and not private.hidden_for_viewer(t, v)
       order by ts_rank(t.search_tsv, tsq) desc, t.created_at desc limit lim) x;
  end if;
  if _kind in ('all','tags') then
    select coalesce(jsonb_agg(jsonb_build_object('tag', x.tag, 'count', x.n)), '[]') into tags from (
      select h.tag, count(*) n from public.transmission_hashtags h where h.tag like lower(btrim(q, '#')) || '%'
       group by h.tag order by count(*) desc limit lim) x;
  end if;
  if _kind in ('all','communities') then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]') into comms from (
      select c.id, c.slug, c.name, c.description, c.topic, c.visibility, c.accent, c.avatar_url, c.member_count
        from public.communities c
       where c.status = 'active' and (c.name ilike '%' || replace(q, '%', '') || '%' or c.slug ilike '%' || replace(q, '%', '') || '%' or c.topic ilike '%' || replace(q, '%', '') || '%')
       order by c.member_count desc limit lim) x;
  end if;
  return jsonb_build_object('beings', beings, 'posts', posts, 'tags', tags, 'communities', comms);
end $$;

drop trigger if exists post_views_count on public.post_views;
drop function if exists private.post_views_count();
drop table if exists public.transmission_stats;
drop index if exists public.idx_transmissions_best_key;
drop index if exists public.idx_transmissions_hot_key;
drop index if exists public.idx_transmissions_top_key;
drop index if exists public.idx_transmissions_author_posts;
drop index if exists public.idx_transmissions_community_feed;
drop index if exists public.idx_transmissions_media_feed;
drop index if exists public.idx_transmissions_bursts;
drop index if exists public.idx_profiles_protected;
drop index if exists public.idx_profiles_handle_lower_pattern;
drop function if exists private.t_best_key(integer, integer, integer, integer, integer, integer, timestamptz);
drop function if exists private.t_hot_key(integer, integer, integer, integer, integer, integer, timestamptz);
drop function if exists private.t_engagement(integer, integer, integer, integer, integer, integer);
drop function if exists private.epoch_hours(timestamptz);
drop function if exists private.viewer_following_ids();
drop function if exists private.viewer_block_ids();
drop function if exists private.search_post_ids(tsquery, integer);
