-- Alienbook production readiness — migration 5/8: social API (RPCs)
-- Read RPCs are SECURITY INVOKER: every row they return passes the caller's RLS policies.
-- Write RPCs that must touch rows the caller cannot write directly are SECURITY DEFINER and
-- validate the caller explicitly. All return jsonb so the browser gets one round trip per screen.
-- Rollback: supabase/rollback/20261129000400_social_rpc_api.down.sql

-- ───────────────────────────── JSON shapes ──────────────────────────
create or replace function private.profile_json(p public.profiles) returns jsonb
language sql stable set search_path = '' as $$
  select case when p.id is null then null else jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'species', p.species, 'aura_color', p.aura_color,
    'dimension_tier', p.dimension_tier, 'rank', p.rank, 'bio', p.bio, 'frequency', p.frequency, 'mission', p.mission,
    'profile_link', p.profile_link, 'links', p.links, 'avatar_url', p.avatar_url, 'banner_url', p.banner_url,
    'location', p.location, 'is_demo', p.is_demo, 'is_protected', p.is_protected,
    'account_status', case when p.account_status = 'suspended' and p.suspended_until < now() then 'active' else p.account_status end,
    'followers_count', p.followers_count, 'following_count', p.following_count, 'posts_count', p.posts_count,
    'created_at', p.created_at) end;
$$;

-- Public profile JSON by id. SECURITY DEFINER so callers never need whole-row access to profiles
-- (column privileges hide private fields from anon/authenticated); only public fields are returned.
create or replace function private.pj(_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.profile_json(p) from public.profiles p where p.id = _id;
$$;

-- privacy_settings rows are owner-only under RLS, so invoker RPCs check them through this helper.
create or replace function private.hidden_from_search(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.privacy_settings ps where ps.user_id = _uid and not ps.show_in_search);
$$;

create or replace function private.poll_json(_tid uuid, _viewer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', pl.id, 'closes_at', pl.closes_at, 'closed', (pl.closes_at is not null and pl.closes_at <= now()),
    'total', (select count(*) from public.poll_votes v where v.poll_id = pl.id),
    'my_option', (select v.option_id from public.poll_votes v where v.poll_id = pl.id and v.user_id = _viewer),
    'options', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label,
                   'votes', (select count(*) from public.poll_votes v where v.option_id = o.id)) order by o.position)
               from public.poll_options o where o.poll_id = pl.id), '[]'::jsonb))
  from public.polls pl where pl.transmission_id = _tid
  limit 1;
$$;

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

-- Viewer-specific exclusions (mutes and "Not interested"/Dissonance) for feeds.
create or replace function private.hidden_for_viewer(t public.transmissions, _viewer uuid) returns boolean
language sql stable set search_path = '' as $$
  select _viewer is not null and t.author_id <> _viewer and (
    exists (select 1 from public.mutes m where m.muter_id = _viewer and m.target_type = 'being' and m.target = t.author_id::text)
    or exists (select 1 from public.mutes m where m.muter_id = _viewer and m.target_type = 'keyword'
                and position(lower(m.target) in lower(t.content)) > 0)
    or exists (select 1 from public.reactions r where r.user_id = _viewer and r.transmission_id = t.id and r.type = 'dissonance')
  );
$$;

-- Ranking is isolated here so a learned recommender can replace it without touching callers.
create or replace function private.rank_score(t public.transmissions, _sort text, _viewer uuid) returns double precision
language sql stable set search_path = '' as $$
  with e as (
    select (coalesce(t.resonate_count,0) + coalesce(t.activate_count,0) * 1.5 + coalesce(t.transmit_count,0) * 2.0
            + coalesce(t.codex_count,0) * 1.0 + t.reply_count * 1.5 - coalesce(t.dissonance_count,0) * 2.0)::double precision as eng,
           greatest(extract(epoch from (now() - t.created_at)) / 3600.0, 0.1) as age_h
  )
  select case _sort
    when 'hot'    then sign(e.eng) * log(greatest(abs(e.eng), 1)) - e.age_h / 12.0
    when 'rising' then case when e.age_h > 48 then 0 else e.eng / power(greatest(e.age_h, 0.5), 1.5) end
    when 'top'    then e.eng
    else -- 'best' / for you: decayed engagement + relationship boost
      e.eng * power(0.5, e.age_h / 18.0)
      + case when _viewer is not null and private.follows(_viewer, t.author_id) then 25 else 0 end
  end from e;
$$;

-- ─────────────────────────────── feeds ──────────────────────────────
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

-- A single transmission with its ancestors (oldest first) and first page of direct replies.
create or replace function public.get_thread(_id uuid, _limit integer default 50) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.transmissions; anc jsonb; reps jsonb; n integer; lim integer := least(greatest(_limit, 1), 100);
begin
  select * into t from public.transmissions where id = _id;
  if t.id is null then return jsonb_build_object('post', null); end if;
  with recursive up as (
    select p as row, p.parent_id as pid, 1 as d from public.transmissions p where p.id = t.parent_id
    union all
    select p, p.parent_id, up.d + 1 from public.transmissions p join up on p.id = up.pid where up.d < 20
  )
  select jsonb_agg(private.post_json(u.row, v) order by u.d desc) into anc from up u;
  select jsonb_agg(private.post_json(r, v) order by (r).created_at, (r).id), count(*) into reps, n
    from (select r from public.transmissions r where r.parent_id = t.id order by r.created_at, r.id limit lim) x;
  return jsonb_build_object('post', private.post_json(t, v), 'ancestors', coalesce(anc, '[]'::jsonb),
    'replies', coalesce(reps, '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('after', (reps -> (lim - 1)) ->> 'created_at', 'after_id', (reps -> (lim - 1)) ->> 'id') end);
end $$;

-- Further direct replies of any transmission, oldest first (default comment order).
create or replace function public.get_replies(_parent uuid, _after timestamptz default null, _after_id uuid default null, _limit integer default 50)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); reps jsonb; n integer; lim integer := least(greatest(_limit, 1), 100);
begin
  select jsonb_agg(private.post_json(r, v) order by (r).created_at, (r).id), count(*) into reps, n
    from (select r from public.transmissions r where r.parent_id = _parent
            and (_after is null or (r.created_at, r.id) > (_after, coalesce(_after_id, '00000000-0000-0000-0000-000000000000'::uuid)))
           order by r.created_at, r.id limit lim) x;
  return jsonb_build_object('items', coalesce(reps, '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('after', (reps -> (lim - 1)) ->> 'created_at', 'after_id', (reps -> (lim - 1)) ->> 'id') end);
end $$;

-- ───────────────────────────── profiles ─────────────────────────────
create or replace function public.get_profile(_handle text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); p public.profiles;
begin
  select * into p from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if p.id is null then return null; end if;
  return private.profile_json(p) || jsonb_build_object(
    'viewer', jsonb_build_object(
      'is_me', coalesce(p.id = v, false),
      'following', private.follows(v, p.id),
      'followed_by', private.follows(p.id, v),
      'requested', exists (select 1 from public.follow_requests r where r.requester_id = v and r.target_id = p.id),
      'blocked', exists (select 1 from public.blocks b where b.blocker_id = v and b.blocked_id = p.id),
      'muted', exists (select 1 from public.mutes m where m.muter_id = v and m.target_type = 'being' and m.target = p.id::text),
      'can_view_posts', p.id = v or not p.is_protected or private.follows(v, p.id)),
    'pinned_id', (select t.id from public.transmissions t where t.author_id = p.id and t.pinned and t.parent_id is null limit 1));
end $$;

create or replace function public.get_my_profile() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); p public.profiles;
begin
  if v is null then return null; end if;
  select * into p from public.profiles where id = v;
  if p.id is null then return null; end if;
  return private.profile_json(p) || jsonb_build_object(
    'onboarding_complete', p.onboarding_complete, 'starseeds_balance', p.starseeds_balance, 'starseeds_lifetime', p.starseeds_lifetime,
    'invite_code', p.invite_code, 'is_test', p.is_test, 'suspended_until', p.suspended_until, 'status_reason', p.status_reason,
    'handle_changed_at', p.handle_changed_at,
    'roles', coalesce((select jsonb_agg(r.role) from public.user_roles r where r.user_id = v), '[]'::jsonb)
             || case when p.is_admin then '["admin"]'::jsonb else '[]'::jsonb end,
    'privacy', (select to_jsonb(s) - 'user_id' from public.privacy_settings s where s.user_id = v),
    'notification_preferences', (select to_jsonb(n) - 'user_id' from public.notification_preferences n where n.user_id = v));
end $$;

create or replace function public.get_follow_list(_handle text, _kind text default 'followers', _before timestamptz default null, _limit integer default 40)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); pid uuid; items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  select id into pid from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if pid is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  with page as (
    select f.created_at, case when _kind = 'following' then f.following_id else f.follower_id end as uid from public.follows f
     where (case when _kind = 'following' then f.follower_id else f.following_id end) = pid
       and (_before is null or f.created_at < _before)
     order by f.created_at desc limit lim
  )
  select jsonb_agg(private.pj(x.uid) || jsonb_build_object('viewer_following', private.follows(v, x.uid), 'followed_at', x.created_at) order by x.created_at desc),
         count(*), min(x.created_at) into items, n, last_at from page x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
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

-- ─────────────────────────── search & trends ────────────────────────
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

-- ───────────────────────────── reactions ────────────────────────────
create or replace function public.toggle_reaction(_tid uuid, _type public.reaction_type, _variant text default null, _on boolean default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); exists_ boolean; t record;
begin
  if v is null then raise exception 'sign in to react' using errcode = '28000'; end if;
  select true into exists_ from public.reactions where user_id = v and transmission_id = _tid and type = _type;
  if coalesce(exists_, false) and (_on is null or _on = false) then
    if _on is null and _type = 'resonate' and _variant is not null and exists (select 1 from public.reactions where user_id = v and transmission_id = _tid and type = 'resonate' and variant is distinct from _variant) then
      update public.reactions set variant = _variant where user_id = v and transmission_id = _tid and type = 'resonate';
    else
      delete from public.reactions where user_id = v and transmission_id = _tid and type = _type;
    end if;
  elsif not coalesce(exists_, false) and (_on is null or _on = true) then
    insert into public.reactions (user_id, transmission_id, type, variant)
    values (v, _tid, _type, case when _type = 'resonate' then coalesce(_variant, 'resonate') end)
    on conflict (user_id, transmission_id, type) do nothing;
  end if;
  select resonate_count, activate_count, transmit_count, codex_count, reply_count into t from public.transmissions where id = _tid;
  return jsonb_build_object(
    'viewer', coalesce((select jsonb_object_agg(r.type, coalesce(r.variant, 'on')) from public.reactions r where r.user_id = v and r.transmission_id = _tid), '{}'::jsonb),
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count, 'codex', t.codex_count, 'replies', t.reply_count));
end $$;

create or replace function public.get_reactors(_tid uuid, _type public.reaction_type default 'resonate', _limit integer default 40)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.pj(r.user_id) || jsonb_build_object('variant', r.variant) order by r.created_at desc), '[]'::jsonb)
    from (select * from public.reactions r where r.transmission_id = _tid and r.type = _type and _type in ('resonate','activate','transmit')
           order by r.created_at desc limit least(greatest(_limit, 1), 100)) r;
$$;

-- Author-only or moderator deletion. A transmission with replies becomes a tombstone so the
-- conversation under it survives; otherwise it is removed.
create or replace function public.delete_transmission(_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.transmissions; by_mod boolean := false;
begin
  select * into t from public.transmissions where id = _id;
  if t.id is null then raise exception 'transmission not found' using errcode = 'P0002'; end if;
  if t.author_id is distinct from v then
    by_mod := t.community_id is not null and public.is_community_mod(t.community_id, v);
    if not by_mod then raise exception 'you can only delete your own transmissions' using errcode = '42501'; end if;
  end if;
  if by_mod then
    update public.transmissions set moderation_state = 'removed', moderated_at = now(), moderated_by = v, moderation_reason = 'removed by community moderator' where id = _id;
    insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
    values (v, 'transmission', _id::text, 'community_remove', 'community moderator', jsonb_build_object('community_id', t.community_id));
    return jsonb_build_object('result', 'removed');
  end if;
  if exists (select 1 from public.transmissions c where c.parent_id = _id) then
    update public.transmissions set content = '', media_urls = '{}', link_url = null, deleted_at = now(), pinned = false where id = _id;
    delete from public.polls where transmission_id = _id;
    return jsonb_build_object('result', 'tombstoned');
  end if;
  delete from public.transmissions where id = _id;
  return jsonb_build_object('result', 'deleted');
end $$;

-- ───────────────────────── follow graph & safety ────────────────────
create or replace function public.follow_user(_target uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in to follow' using errcode = '28000'; end if;
  if v = _target then raise exception 'you cannot follow yourself' using errcode = '22023'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to follow right now' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = _target) then raise exception 'being not found' using errcode = 'P0002'; end if;
  if private.is_blocked_pair(v, _target) then raise exception 'cannot follow this being' using errcode = '42501'; end if;
  perform private.rate_limit('follows', private.recent_count('follows', v, interval '1 hour'), private.setting_int('limits.follows_per_hour', 120));
  if private.follows(v, _target) then return jsonb_build_object('state', 'following'); end if;
  if private.author_is_protected(_target) then
    insert into public.follow_requests (requester_id, target_id) values (v, _target) on conflict do nothing;
    perform private.notify(_target, v, 'follow_request', 'profile', v, jsonb_build_object('handle', private.handle_of(v)), 'follow_request:' || v);
    return jsonb_build_object('state', 'requested');
  end if;
  insert into public.follows (follower_id, following_id) values (v, _target) on conflict do nothing;
  return jsonb_build_object('state', 'following');
end $$;

create or replace function public.unfollow_user(_target uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.follows where follower_id = (select auth.uid()) and following_id = _target;
  delete from public.follow_requests where requester_id = (select auth.uid()) and target_id = _target;
  return jsonb_build_object('state', 'none');
end $$;

create or replace function public.respond_follow_request(_requester uuid, _accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if not exists (select 1 from public.follow_requests where requester_id = _requester and target_id = v) then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  delete from public.follow_requests where requester_id = _requester and target_id = v;
  if _accept and not private.is_blocked_pair(v, _requester) then
    insert into public.follows (follower_id, following_id) values (_requester, v) on conflict do nothing;
    perform private.notify(_requester, v, 'follow_accept', 'profile', v, jsonb_build_object('handle', private.handle_of(v)), 'follow_accept:' || v);
  end if;
  return jsonb_build_object('accepted', _accept);
end $$;

create or replace function public.list_follow_requests() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.pj(r.requester_id) || jsonb_build_object('requested_at', r.created_at) order by r.created_at desc), '[]'::jsonb)
    from public.follow_requests r where r.target_id = (select auth.uid());
$$;

create or replace function public.set_block(_target uuid, _blocked boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _blocked then insert into public.blocks (blocker_id, blocked_id) values (v, _target) on conflict do nothing;
  else delete from public.blocks where blocker_id = v and blocked_id = _target; end if;
  return jsonb_build_object('blocked', _blocked);
end $$;

create or replace function public.set_mute(_type text, _target text, _muted boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); tgt text := case when _type = 'keyword' then lower(btrim(_target)) else btrim(_target) end;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _type not in ('being','keyword') or char_length(tgt) not between 1 and 100 then raise exception 'invalid mute' using errcode = '22023'; end if;
  if _muted then insert into public.mutes (muter_id, target_type, target) values (v, _type, tgt) on conflict do nothing;
  else delete from public.mutes where muter_id = v and target_type = _type and target = tgt; end if;
  return jsonb_build_object('muted', _muted);
end $$;

create or replace function public.list_my_safety() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'blocked', coalesce((select jsonb_agg(private.pj(b.blocked_id)) from public.blocks b where b.blocker_id = (select auth.uid())), '[]'::jsonb),
    'muted_beings', coalesce((select jsonb_agg(private.pj(m.target::uuid)) from public.mutes m where m.muter_id = (select auth.uid()) and m.target_type = 'being' and m.target ~ '^[0-9a-f-]{36}$'), '[]'::jsonb),
    'muted_keywords', coalesce((select jsonb_agg(m.target) from public.mutes m where m.muter_id = (select auth.uid()) and m.target_type = 'keyword'), '[]'::jsonb));
$$;

create or replace function public.report_content(_type text, _target text, _reason text, _details text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); rid uuid;
begin
  if v is null then raise exception 'sign in to report' using errcode = '28000'; end if;
  insert into public.reports (reporter_id, target_type, target_id, reason, details)
  values (v, _type, _target, _reason, nullif(btrim(coalesce(_details, '')), ''))
  on conflict do nothing returning id into rid;
  return jsonb_build_object('ok', true, 'duplicate', rid is null);
end $$;

create or replace function public.submit_appeal(_target_type text, _target_id text, _message text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); aid uuid; owns boolean;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  owns := case _target_type
    when 'transmission' then exists (select 1 from public.transmissions where id::text = _target_id and author_id = v)
    when 'profile' then _target_id = v::text else false end;
  if not owns then raise exception 'you can only appeal actions on your own content or account' using errcode = '42501'; end if;
  insert into public.moderation_appeals (user_id, target_type, target_id, message, action_id)
  values (v, _target_type, _target_id, btrim(_message),
          (select id from public.moderation_actions where target_type = _target_type and target_id = _target_id order by created_at desc limit 1))
  on conflict do nothing returning id into aid;
  return jsonb_build_object('ok', aid is not null);
end $$;

-- ─────────────────────────── notifications ──────────────────────────
create or replace function public.get_notifications(_filter text default 'all', _before timestamptz default null, _limit integer default 40)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  if v is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  with page as (
    select x.* from public.notifications x
     where x.user_id = v and (_before is null or x.created_at < _before)
       and (_filter = 'all' or (_filter = 'mentions' and x.type in ('mention','reply','comment','quote')) or (_filter = 'unread' and not x.read))
     order by x.created_at desc limit lim
  )
  select jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'read', p.read, 'created_at', p.created_at,
           'entity_type', p.entity_type, 'entity_id', p.entity_id, 'payload', p.payload,
           'actor', private.pj(p.actor_id)) order by p.created_at desc),
         count(*), min(p.created_at) into items, n, last_at from page p;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
end $$;

create or replace function public.mark_notifications_read(_ids uuid[] default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  update public.notifications set read = true, read_at = now()
   where user_id = (select auth.uid()) and not read and (_ids is null or id = any(_ids));
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.get_unread_counts() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'notifications', (select count(*) from public.notifications n where n.user_id = (select auth.uid()) and not n.read and n.type not in ('message','message_request')),
    'messages', (select count(*) from public.conversation_members cm
                   join public.messages m on m.conversation_id = cm.conversation_id
                  where cm.user_id = (select auth.uid()) and m.sender_id <> cm.user_id and m.created_at > cm.last_read_at
                    and cm.request_state <> 'declined'),
    'message_requests', (select count(*) from public.conversation_members cm where cm.user_id = (select auth.uid()) and cm.request_state = 'pending'),
    'follow_requests', (select count(*) from public.follow_requests r where r.target_id = (select auth.uid())));
$$;

-- ───────────────────────────── messaging ────────────────────────────
create or replace function public.start_conversation(_other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); key text; cid uuid; dm text; state text;
begin
  if v is null then raise exception 'sign in to message' using errcode = '28000'; end if;
  if _other = v then raise exception 'you cannot message yourself' using errcode = '22023'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to message right now' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = _other and not is_demo) then
    raise exception 'this being cannot receive messages' using errcode = '42501';
  end if;
  if private.is_blocked_pair(v, _other) then raise exception 'you cannot message this being' using errcode = '42501'; end if;
  key := least(v::text, _other::text) || ':' || greatest(v::text, _other::text);
  select id into cid from public.conversations where dm_key = key;
  if cid is not null then return cid; end if;
  dm := coalesce(private.who_can(_other, 'dm'), 'everyone');
  if dm = 'nobody' then raise exception 'this being does not accept messages' using errcode = '42501'; end if;
  if dm in ('following','followed') and not private.follows(_other, v) then
    raise exception 'this being only accepts messages from beings they follow' using errcode = '42501';
  end if;
  state := case when private.follows(_other, v) then 'accepted' else 'pending' end;
  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id, request_state) values (cid, v, 'accepted'), (cid, _other, state);
  return cid;
end $$;

create or replace function public.respond_message_request(_conversation uuid, _accept boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  update public.conversation_members set request_state = case when _accept then 'accepted' else 'declined' end
   where conversation_id = _conversation and user_id = (select auth.uid()) and request_state = 'pending';
  return jsonb_build_object('accepted', _accept);
end $$;

create or replace function public.list_conversations() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'last_message_at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', c.id, 'type', c.type, 'title', c.title, 'last_message_at', c.last_message_at,
      'request_state', me.request_state, 'last_read_at', me.last_read_at,
      'unread', (select count(*) from public.messages m where m.conversation_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
      'members', (select coalesce(jsonb_agg(private.pj(cm.user_id) || jsonb_build_object('request_state', cm.request_state, 'last_read_at', cm.last_read_at)), '[]'::jsonb)
                    from public.conversation_members cm
                   where cm.conversation_id = c.id and cm.user_id <> me.user_id)) as x
      from public.conversation_members me join public.conversations c on c.id = me.conversation_id
     where me.user_id = (select auth.uid()) and me.request_state <> 'declined'
  ) s;
$$;

create or replace function public.mark_conversation_read(_conversation uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.conversation_members set last_read_at = now() where conversation_id = _conversation and user_id = (select auth.uid());
  update public.notifications set read = true, read_at = now() where user_id = (select auth.uid()) and dedupe_key = 'message:' || _conversation and not read;
$$;

-- ─────────────────────────── communities ────────────────────────────
create or replace function public.join_community(_community uuid, _message text default null) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); vis text;
begin
  if v is null then raise exception 'sign in to join' using errcode = '28000'; end if;
  select visibility into vis from public.communities where id = _community and status = 'active';
  if vis is null then raise exception 'community not found' using errcode = 'P0002'; end if;
  if private.is_community_member(_community, v) then return jsonb_build_object('state', 'member'); end if;
  if vis = 'public' then
    insert into public.community_members (community_id, user_id) values (_community, v) on conflict do nothing;
    return jsonb_build_object('state', 'member');
  end if;
  insert into public.community_join_requests (community_id, user_id, message) values (_community, v, left(_message, 500)) on conflict do nothing;
  return jsonb_build_object('state', 'requested');
end $$;

create or replace function public.leave_community(_community uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.community_members where community_id = _community and user_id = (select auth.uid());
  delete from public.community_join_requests where community_id = _community and user_id = (select auth.uid());
  return jsonb_build_object('state', 'none');
end $$;

create or replace function public.community_manage(_community uuid, _action text, _user uuid default null, _transmission uuid default null, _reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); is_owner boolean;
begin
  if not public.is_community_mod(_community, v) then raise exception 'moderators only' using errcode = '42501'; end if;
  is_owner := exists (select 1 from public.communities where id = _community and owner_id = v);
  case _action
    when 'approve' then
      delete from public.community_join_requests where community_id = _community and user_id = _user;
      insert into public.community_members (community_id, user_id, role) values (_community, _user, 'member') on conflict do nothing;
      perform private.notify(_user, v, 'community', 'community', _community, jsonb_build_object('handle', private.handle_of(v), 'event', 'join_approved', 'community_id', _community), null);
    when 'reject' then delete from public.community_join_requests where community_id = _community and user_id = _user;
    when 'promote' then
      if not is_owner then raise exception 'only the owner can appoint moderators' using errcode = '42501'; end if;
      update public.community_members set role = 'mod' where community_id = _community and user_id = _user and role = 'member';
    when 'demote' then
      if not is_owner then raise exception 'only the owner can remove moderators' using errcode = '42501'; end if;
      update public.community_members set role = 'member' where community_id = _community and user_id = _user and role = 'mod';
    when 'kick' then
      delete from public.community_members where community_id = _community and user_id = _user and role <> 'owner'
        and (is_owner or role = 'member');
    when 'ban' then
      delete from public.community_members where community_id = _community and user_id = _user and role <> 'owner' and (is_owner or role = 'member');
      insert into public.community_bans (community_id, user_id, banned_by, reason) values (_community, _user, v, left(_reason, 500)) on conflict do nothing;
    when 'unban' then delete from public.community_bans where community_id = _community and user_id = _user;
    when 'remove_post', 'restore_post', 'pin_post', 'unpin_post' then
      update public.transmissions set
        moderation_state = case _action when 'remove_post' then 'removed' when 'restore_post' then 'visible' else moderation_state end,
        pinned = case _action when 'pin_post' then true when 'unpin_post' then false else pinned end,
        moderated_at = now(), moderated_by = v, moderation_reason = left(_reason, 500)
       where id = _transmission and community_id = _community;
    when 'transfer' then
      if not is_owner then raise exception 'only the owner can transfer ownership' using errcode = '42501'; end if;
      if not private.is_community_member(_community, _user) then raise exception 'the new owner must be a member' using errcode = '22023'; end if;
      update public.community_members set role = 'mod' where community_id = _community and user_id = v;
      update public.community_members set role = 'owner' where community_id = _community and user_id = _user;
      update public.communities set owner_id = _user where id = _community;
    else raise exception 'unknown action' using errcode = '22023';
  end case;
  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
  values (v, case when _transmission is not null then 'transmission' else 'profile' end, coalesce(_transmission, _user)::text,
          'community_' || _action, _reason, jsonb_build_object('community_id', _community));
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────── Starseeds (existing mechanics only) ─────────────────────
-- Award costs come from award_types.cost, channel prices from channels.price and mission rewards
-- from missions.reward_starseeds — all defined before this work. No new earning rules are added.
create or replace function public.give_award(_tid uuid, _award text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); cost integer; bal integer; author uuid;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select a.cost into cost from public.award_types a where a.id = _award;
  if cost is null then raise exception 'award not found' using errcode = 'P0002'; end if;
  if not private.can_view_transmission(_tid, v) then raise exception 'transmission not found' using errcode = 'P0002'; end if;
  select author_id into author from public.transmissions where id = _tid;
  if author = v then raise exception 'you cannot award your own transmission' using errcode = '22023'; end if;
  update public.profiles set starseeds_balance = starseeds_balance - cost where id = v and starseeds_balance >= cost returning starseeds_balance into bal;
  if bal is null then raise exception 'not enough Starseeds' using errcode = 'PT402'; end if;
  insert into public.award_gifts (transmission_id, giver_id, award_id) values (_tid, v, _award);
  return jsonb_build_object('ok', true, 'balance', bal);
end $$;

create or replace function public.unlock_channel(_channel uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); price integer; bal integer;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select c.price into price from public.channels c where c.id = _channel;
  if price is null then raise exception 'channel not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.channel_members where channel_id = _channel and user_id = v) then return jsonb_build_object('ok', true, 'already', true); end if;
  if price > 0 then
    update public.profiles set starseeds_balance = starseeds_balance - price where id = v and starseeds_balance >= price returning starseeds_balance into bal;
    if bal is null then raise exception 'not enough Starseeds' using errcode = 'PT402'; end if;
  end if;
  insert into public.channel_members (channel_id, user_id) values (_channel, v) on conflict do nothing;
  return jsonb_build_object('ok', true, 'balance', bal);
end $$;

create or replace function private.mission_progress(_uid uuid, _req text, _type public.mission_type) returns integer
language sql stable security definer set search_path = '' as $$
  with win as (select case _type when 'daily' then date_trunc('day', now()) when 'weekly' then date_trunc('week', now()) else '-infinity'::timestamptz end as since)
  select case _req
    when 'post_count' then (select count(*)::int from public.transmissions t, win where t.author_id = _uid and t.parent_id is null and t.created_at >= win.since)
    when 'reaction_received' then (select count(*)::int from public.reactions r join public.transmissions t on t.id = r.transmission_id, win
                                    where t.author_id = _uid and r.user_id <> _uid and r.created_at >= win.since)
    when 'login' then (select count(*)::int from public.user_activity_days d, win where d.user_id = _uid and d.day >= win.since::date)
    when 'follow_count' then (select count(*)::int from public.follows f, win where f.follower_id = _uid and f.created_at >= win.since)
    when 'invite_count' then (select count(*)::int from public.profiles p, win where p.referred_by = _uid and p.created_at >= win.since)
    else 0 end;
$$;

create or replace function public.my_missions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'title', m.title, 'description', m.description, 'type', m.type, 'requirement_type', m.requirement_type,
      'requirement_value', m.requirement_value, 'reward_starseeds', m.reward_starseeds,
      'progress', least(private.mission_progress((select auth.uid()), m.requirement_type, m.type), m.requirement_value),
      'claimed', exists (select 1 from public.user_missions um where um.user_id = (select auth.uid()) and um.mission_id = m.id and um.claimed
                          and um.completed_at >= case m.type when 'daily' then date_trunc('day', now()) when 'weekly' then date_trunc('week', now()) else '-infinity'::timestamptz end))
    order by m.type, m.reward_starseeds), '[]'::jsonb)
  from public.missions m where m.is_active and (m.expires_at is null or m.expires_at > now()) and (select auth.uid()) is not null;
$$;

create or replace function public.claim_mission(_mission uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); m public.missions; prog integer; since timestamptz; bal integer;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into m from public.missions where id = _mission and is_active;
  if m.id is null then raise exception 'mission not found' using errcode = 'P0002'; end if;
  since := case m.type when 'daily' then date_trunc('day', now()) when 'weekly' then date_trunc('week', now()) else '-infinity'::timestamptz end;
  perform pg_advisory_xact_lock(hashtext(v::text || m.id::text));
  if exists (select 1 from public.user_missions where user_id = v and mission_id = m.id and claimed and completed_at >= since) then
    raise exception 'already claimed for this period' using errcode = '23505';
  end if;
  prog := private.mission_progress(v, m.requirement_type, m.type);
  if prog < m.requirement_value then raise exception 'mission not complete yet' using errcode = '22023'; end if;
  insert into public.user_missions (user_id, mission_id, progress, completed, claimed, completed_at) values (v, m.id, prog, true, true, now());
  update public.profiles set starseeds_balance = starseeds_balance + coalesce(m.reward_starseeds, 0),
                             starseeds_lifetime = starseeds_lifetime + coalesce(m.reward_starseeds, 0)
   where id = v returning starseeds_balance into bal;
  return jsonb_build_object('ok', true, 'balance', bal, 'reward', m.reward_starseeds);
end $$;

-- ─────────────────────────────── polls ──────────────────────────────
create or replace function public.create_poll(_tid uuid, _options text[], _closes_at timestamptz default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare pid uuid; i integer;
begin
  if not exists (select 1 from public.transmissions where id = _tid and author_id = (select auth.uid())) then
    raise exception 'only the author can attach a poll' using errcode = '42501';
  end if;
  if array_length(_options, 1) not between 2 and 4 then raise exception 'polls have 2–4 options' using errcode = '22023'; end if;
  insert into public.polls (transmission_id, closes_at) values (_tid, least(coalesce(_closes_at, now() + interval '1 day'), now() + interval '7 days')) returning id into pid;
  for i in 1 .. array_length(_options, 1) loop
    insert into public.poll_options (poll_id, position, label) values (pid, i - 1, left(btrim(_options[i]), 80));
  end loop;
  update public.transmissions set post_type = 'poll' where id = _tid;
  return pid;
end $$;

create or replace function public.vote_poll(_poll uuid, _option uuid) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare tid uuid;
begin
  insert into public.poll_votes (poll_id, option_id, user_id) values (_poll, _option, (select auth.uid()));
  select transmission_id into tid from public.polls where id = _poll;
  return private.poll_json(tid, (select auth.uid()));
exception when unique_violation then
  raise exception 'you already voted in this poll' using errcode = '23505';
end $$;

-- ─────────────────────── account self-service ───────────────────────
create or replace function public.touch_activity() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not exists (select 1 from public.profiles where id = (select auth.uid()) and is_demo) then
    perform private.touch_activity((select auth.uid()));
  end if;
end $$;

create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as v)
  select case when (select v from me) is null then null else jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u, me where u.id = me.v),
    'profile', (select to_jsonb(p) from public.profiles p, me where p.id = me.v),
    'privacy_settings', (select to_jsonb(s) from public.privacy_settings s, me where s.user_id = me.v),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n, me where n.user_id = me.v),
    'transmissions', coalesce((select jsonb_agg(to_jsonb(t) - 'search_tsv' order by t.created_at) from public.transmissions t, me where t.author_id = me.v), '[]'),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', r.transmission_id, 'type', r.type, 'variant', r.variant, 'created_at', r.created_at)) from public.reactions r, me where r.user_id = me.v), '[]'),
    'following', coalesce((select jsonb_agg(jsonb_build_object('id', f.following_id, 'since', f.created_at)) from public.follows f, me where f.follower_id = me.v), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('id', f.follower_id, 'since', f.created_at)) from public.follows f, me where f.following_id = me.v), '[]'),
    'blocks', coalesce((select jsonb_agg(b.blocked_id) from public.blocks b, me where b.blocker_id = me.v), '[]'),
    'mutes', coalesce((select jsonb_agg(jsonb_build_object('type', m.target_type, 'target', m.target)) from public.mutes m, me where m.muter_id = me.v), '[]'),
    'communities', coalesce((select jsonb_agg(jsonb_build_object('community_id', c.community_id, 'role', c.role, 'since', c.created_at)) from public.community_members c, me where c.user_id = me.v), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at)) from public.reports r, me where r.reporter_id = me.v), '[]'),
    'messages_note', 'Direct messages are end-to-end encrypted; the server only holds ciphertext, exported here as stored.',
    'messages', coalesce((select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'created_at', m.created_at, 'ciphertext', m.ciphertext, 'nonce', m.nonce)) from public.messages m, me where m.sender_id = me.v), '[]'),
    'oracle_messages', coalesce((select jsonb_agg(jsonb_build_object('role', o.role, 'content', o.content, 'created_at', o.created_at)) from public.oracle_messages o, me where o.user_id = me.v), '[]')
  ) end;
$$;

-- Permanent account deletion, confirmed by re-typing the handle. Posts that others replied to
-- become tombstones (profiles_before_delete); communities pass to an heir (auth_user_before_delete).
-- Storage files are removed by the client before calling this (owner-only storage policies).
create or replace function public.delete_my_account(_confirm_handle text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); h text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select handle into h from public.profiles where id = v;
  if h is null or lower(btrim(_confirm_handle, '@ ')) <> lower(h) then raise exception 'type your handle exactly to confirm' using errcode = '22023'; end if;
  if private.has_role(v, array['super_admin']) and (select count(*) from public.user_roles where role = 'super_admin') <= 1 then
    raise exception 'the last super admin cannot delete their account' using errcode = '42501';
  end if;
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details) values (v, 'self_delete_account', 'profile', v::text, jsonb_build_object('handle', h));
  delete from auth.users where id = v;
  return jsonb_build_object('deleted', true);
end $$;

-- Lightweight client error intake for monitoring (no message bodies, tokens or PII stored).
create table if not exists public.client_events (
  id bigint generated always as identity primary key,
  user_id uuid,
  kind text not null check (kind in ('error','web_vital','realtime','upload_failed')),
  name text not null check (char_length(name) <= 120),
  value double precision,
  path text check (char_length(path) <= 200),
  detail text check (char_length(detail) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists idx_client_events_created on public.client_events (created_at desc);
alter table public.client_events enable row level security;
revoke all on public.client_events from anon, authenticated;

create or replace function public.log_client_event(_kind text, _name text, _value double precision default null, _path text default null, _detail text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.client_events where created_at > now() - interval '1 minute' and user_id is not distinct from (select auth.uid())) > 30 then return; end if;
  insert into public.client_events (user_id, kind, name, value, path, detail)
  values ((select auth.uid()), _kind, left(_name, 120), _value, left(regexp_replace(coalesce(_path, ''), '[?#].*$', ''), 200), left(_detail, 500));
end $$;

-- ───────────────────────────── grants ───────────────────────────────
revoke execute on function public.get_my_profile(), public.give_award(uuid, text), public.unlock_channel(uuid), public.claim_mission(uuid),
  public.my_missions(), public.export_my_data(), public.delete_my_account(text), public.follow_user(uuid), public.respond_follow_request(uuid, boolean),
  public.delete_transmission(uuid), public.start_conversation(uuid), public.submit_appeal(text, text, text), public.community_manage(uuid, text, uuid, uuid, text),
  public.touch_activity() from public, anon;
grant execute on function public.get_my_profile(), public.give_award(uuid, text), public.unlock_channel(uuid), public.claim_mission(uuid),
  public.my_missions(), public.export_my_data(), public.delete_my_account(text), public.follow_user(uuid), public.respond_follow_request(uuid, boolean),
  public.delete_transmission(uuid), public.start_conversation(uuid), public.submit_appeal(text, text, text), public.community_manage(uuid, text, uuid, uuid, text),
  public.touch_activity() to authenticated;
