-- Phase 2 · Content & stories.
--   1. Text parsing helpers shared by the transmissions triggers: hashtags and @mentions use one regex each
--      (QA-20: "support@bob.com" no longer mentions @bob — a mention is not preceded by a word character or a dot,
--      same rule as src/lib/text.ts). Edits re-sync hashtags with the same Unicode-aware rule as inserts, and mentions too.
--   2. Image descriptions (alt text): transmissions.media_alt, index-aligned with media_urls (QA-15).
--   3. Bursts (stories): story_views (one row per viewer per story, written only by record_story_view),
--      author-only viewer list, per-viewer "seen" state and author-only view count in post_json,
--      get_bursts ordered by the viewer's circle, get_my_bursts (own active + expired bursts: the archive).
--   4. toggle_reaction: choosing another glyph on an existing Resonate changes the glyph (QA-02).
--   5. create_transmission: post + poll in one transaction with a client-chosen id, so a retry never
--      duplicates and a failed poll never leaves an orphan post (QA-07).
--   6. Thread notifications: the root author hears about replies deeper in their thread, once per replier.
-- Re-runnable. Rollback: supabase/rollback/20261130000400_content_stories.down.sql

-- ── 1. text helpers ──────────────────────────────────────────────────────────────────────────────
-- Combining marks that belong to a word in scripts where letters carry them (same ranges as 000820).
-- A tag is "#" + 1–50 word characters, not glued to a word, "&" or "/".
create or replace function private.extract_hashtags(_content text) returns setof text
language sql immutable set search_path = '' as $$
  select distinct left(lower(x[2]), 50)
    from regexp_matches(coalesce(_content, ''),
      '(^|[^[:alnum:]_&/̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯])'
      || '#([[:alnum:]_̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯]{1,50})',
      'g') x;
$$;

-- A mention is "@" + 2–30 ASCII handle characters, not preceded by a word character or a dot
-- ("bob@example.com", "first.last@host" are addresses). Returned lower-cased, in order of first appearance.
create or replace function private.extract_mentions(_content text) returns setof text
language sql immutable set search_path = '' as $$
  select s.h from (
    select lower(x.m[2]) as h, x.n
      from regexp_matches(coalesce(_content, ''),
        '(^|[^[:alnum:]_.̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯])'
        || '@([A-Za-z0-9_]{2,30})', 'g') with ordinality as x(m, n)) s
   group by s.h order by min(s.n);
$$;

-- ── 2. image descriptions ────────────────────────────────────────────────────────────────────────
create or replace function private.media_alt_ok(_alt text[]) returns boolean
language sql immutable set search_path = '' as $$
  select _alt is not null
     and coalesce(array_ndims(_alt), 1) = 1
     and cardinality(_alt) <= 4
     and not exists (select 1 from unnest(_alt) a where a is null or char_length(a) > 1000);
$$;

alter table public.transmissions add column if not exists media_alt text[] not null default '{}';
alter table public.transmissions drop constraint if exists transmissions_media_alt_check;
alter table public.transmissions add constraint transmissions_media_alt_check check (private.media_alt_ok(media_alt));
comment on column public.transmissions.media_alt is
  'Image descriptions for screen readers, index-aligned with media_urls ('''' = none). Set when posting; cleared with the media.';
-- Readable wherever the row is; writable only when posting (no UPDATE grant: descriptions follow the media).
grant select (media_alt) on public.transmissions to anon, authenticated;
grant insert (media_alt) on public.transmissions to authenticated;

-- ── 3. story views ───────────────────────────────────────────────────────────────────────────────
create table if not exists public.story_views (
  transmission_id uuid not null references public.transmissions (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (transmission_id, viewer_id)
);
comment on table public.story_views is
  'Who saw a Burst: one row per viewer per story, written only by record_story_view (server time, never the author). Readable by the viewer (own rows) and the story''s author.';
-- viewer list of one story, newest first (keyset on viewed_at, viewer_id)
create index if not exists idx_story_views_story_time on public.story_views (transmission_id, viewed_at desc, viewer_id desc);
-- a being's own views (data export, cascade on account deletion)
create index if not exists idx_story_views_viewer on public.story_views (viewer_id, viewed_at desc);
-- own + followed authors' bursts for the rail and the archive
create index if not exists idx_transmissions_bursts_author on public.transmissions (author_id, created_at desc, id desc)
  where is_burst and parent_id is null and deleted_at is null;

alter table public.story_views enable row level security;
revoke all on public.story_views from public, anon, authenticated;
grant select on public.story_views to authenticated;
grant all on public.story_views to service_role;
drop policy if exists "story_views: own views" on public.story_views;
create policy "story_views: own views" on public.story_views for select to authenticated
  using (viewer_id = (select auth.uid()));
drop policy if exists "story_views: author sees viewers" on public.story_views;
create policy "story_views: author sees viewers" on public.story_views for select to authenticated
  using (exists (select 1 from public.transmissions t where t.id = story_views.transmission_id and t.author_id = (select auth.uid()))
         and not private.is_blocked_pair((select auth.uid()), viewer_id));

-- Exact number of beings who saw a story, as its author may know it (blocked pairs excluded both ways).
create or replace function private.story_view_count(_tid uuid, _author uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.story_views sv
   where sv.transmission_id = _tid
     and not exists (select 1 from public.blocks b
                      where (b.blocker_id = _author and b.blocked_id = sv.viewer_id)
                         or (b.blocker_id = sv.viewer_id and b.blocked_id = _author));
$$;
revoke execute on function private.story_view_count(uuid, uuid) from public, anon, authenticated;

-- Records that the signed-in being saw a Burst. Idempotent (one row per viewer per story), server time,
-- only for a live story the caller can really see; the author's own views are never counted.
create or replace function public.record_story_view(_tid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t record; n integer;
begin
  if v is null then raise exception 'sign in to view bursts' using errcode = '28000'; end if;
  select id, author_id into t from public.transmissions
   where id = _tid and is_burst and parent_id is null and deleted_at is null and expires_at > now();
  if not found or t.author_id is null or t.author_id = v
     or not private.is_active_user(v) or not private.can_view_transmission(_tid, v) then
    return jsonb_build_object('recorded', false);
  end if;
  insert into public.story_views (transmission_id, viewer_id) values (_tid, v) on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('recorded', true, 'first', n = 1);
end $$;
revoke execute on function public.record_story_view(uuid) from public, anon;
grant execute on function public.record_story_view(uuid) to authenticated;

-- Who saw my Burst (author only, also after it expired). Newest first, keyset paging.
create or replace function public.get_story_viewers(_tid uuid, _limit integer default 50, _before timestamptz default null, _before_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 50), 1), 100); items jsonb; n integer; last record;
begin
  if v is null then raise exception 'sign in to continue' using errcode = '28000'; end if;
  if not exists (select 1 from public.transmissions t where t.id = _tid and t.author_id = v and t.is_burst) then
    raise exception 'only the author can see who viewed a burst' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(private.pj(x.viewer_id) || jsonb_build_object('viewed_at', x.viewed_at) order by x.viewed_at desc, x.viewer_id desc), '[]'::jsonb), count(*)
    into items, n
    from (select sv.viewer_id, sv.viewed_at from public.story_views sv
           where sv.transmission_id = _tid
             and (_before is null or (sv.viewed_at, sv.viewer_id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
             and not exists (select 1 from public.blocks b
                              where (b.blocker_id = v and b.blocked_id = sv.viewer_id) or (b.blocker_id = sv.viewer_id and b.blocked_id = v))
           order by sv.viewed_at desc, sv.viewer_id desc limit lim) x;
  return jsonb_build_object(
    'count', private.story_view_count(_tid, v),
    'items', items,
    'next', case when n = lim then jsonb_build_object('before', (items -> (lim - 1)) ->> 'viewed_at', 'before_id', (items -> (lim - 1)) ->> 'id') end);
end $$;
revoke execute on function public.get_story_viewers(uuid, integer, timestamptz, uuid) from public, anon;
grant execute on function public.get_story_viewers(uuid, integer, timestamptz, uuid) to authenticated;

-- ── post_json: + media_alt, + story { seen, views } for bursts ───────────────────────────────────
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
    'media_alt', case when t.deleted_at is not null then '[]'::jsonb else to_jsonb(coalesce(t.media_alt, '{}')) end,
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
  if t.is_burst and t.parent_id is null then
    -- seen: this viewer's ring state (the author has always seen their own). views: only the author learns the number.
    res := res || jsonb_build_object('story', jsonb_build_object(
      'seen', _viewer is not null and (t.author_id = _viewer
              or exists (select 1 from public.story_views sv where sv.transmission_id = t.id and sv.viewer_id = _viewer)),
      'views', case when _viewer is not null and t.author_id = _viewer then private.story_view_count(t.id, _viewer) end));
  end if;
  if t.quote_of is not null and _depth = 0 then
    if private.can_view_transmission(t.quote_of, _viewer) then select * into q from public.transmissions where id = t.quote_of; end if;
    res := res || jsonb_build_object('quote', case when q.id is null then jsonb_build_object('unavailable', true) else private.post_json(q, _viewer, 1) end);
  end if;
  return res;
end $$;

-- ── get_bursts: the viewer's circle first (own, then followed), then recent public bursts ────────
-- SECURITY INVOKER: row visibility (audience, blocks, expiry, moderation) comes from RLS.
create or replace function public.get_bursts(_limit integer default 60) returns jsonb
language sql stable set search_path = '' as $$
  with me as (
    select (select auth.uid()) as id, least(greatest(coalesce(_limit, 60), 1), 120) as lim,
           array_append((select private.viewer_following_ids()), (select auth.uid())) as circle
  ), mine as (
    select t as row, t.author_id, t.created_at, 0 as tier
      from public.transmissions t, me
     where me.id is not null and t.author_id = any (me.circle)
       and t.is_burst and t.parent_id is null and t.deleted_at is null and t.expires_at > now()
       and not private.hidden_for_viewer(t, me.id)
     order by t.created_at desc limit (select lim from me)
  ), discover as (
    -- browser-made bursts live at most 7 days, so the scan of the partial index is bounded
    select t as row, t.author_id, t.created_at, 1 as tier
      from public.transmissions t, me
     where t.is_burst and t.parent_id is null and t.deleted_at is null and t.expires_at > now()
       and t.created_at > now() - interval '8 days'
       and (me.id is null or t.author_id <> all (me.circle))
       and not private.hidden_for_viewer(t, me.id)
     order by t.created_at desc limit (select lim from me)
  ), picked as (
    select * from (select * from mine union all select * from discover) u
     order by u.tier, u.created_at desc limit (select lim from me)
  )
  select coalesce(jsonb_agg(private.post_json(p.row, (select id from me)) order by
           (p.author_id = (select id from me)) desc, p.tier, p.created_at desc), '[]'::jsonb)
    from picked p;
$$;

-- Own bursts, live and expired (the author's archive). Newest first, keyset paging.
create or replace function public.get_my_bursts(_limit integer default 30, _before timestamptz default null, _before_id uuid default null)
returns jsonb language plpgsql stable set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 60); items jsonb; n integer;
begin
  if v is null then raise exception 'sign in to continue' using errcode = '28000'; end if;
  select coalesce(jsonb_agg(private.post_json(x.t, v) order by (x.t).created_at desc, (x.t).id desc), '[]'::jsonb), count(*) into items, n
    from (select t from public.transmissions t
           where t.author_id = v and t.is_burst and t.parent_id is null and t.deleted_at is null
             and (_before is null or (t.created_at, t.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
           order by t.created_at desc, t.id desc limit lim) x;
  return jsonb_build_object('items', items,
    'next', case when n = lim then jsonb_build_object('before', (items -> (lim - 1)) ->> 'created_at', 'before_id', (items -> (lim - 1)) ->> 'id') end);
end $$;
revoke execute on function public.get_my_bursts(integer, timestamptz, uuid) from public, anon;
grant execute on function public.get_my_bursts(integer, timestamptz, uuid) to authenticated;

-- ── 4. toggle_reaction: a different glyph on an existing Resonate changes it (QA-02) ─────────────
--   _on = null  → toggle (same glyph or other types), or change the glyph when a different one is given
--   _on = true  → make sure the reaction exists with this glyph (insert, or change the glyph)
--   _on = false → remove
create or replace function public.toggle_reaction(_tid uuid, _type public.reaction_type, _variant text default null, _on boolean default null)
returns jsonb language plpgsql set search_path = '' as $$
declare v uuid := (select auth.uid()); has boolean := false; cur text; t record;
begin
  if v is null then raise exception 'sign in to react' using errcode = '28000'; end if;
  if _type = 'resonate' and _variant is not null and _variant not in ('resonate', 'ignite', 'awe', 'laugh') then
    raise exception 'unknown reaction' using errcode = '22023';
  end if;
  select true, r.variant into has, cur from public.reactions r where r.user_id = v and r.transmission_id = _tid and r.type = _type;
  has := coalesce(has, false);
  if has then
    if _type = 'resonate' and _variant is not null and cur is distinct from _variant and (_on is null or _on) then
      update public.reactions set variant = _variant where user_id = v and transmission_id = _tid and type = 'resonate';
    elsif _on is null or _on = false then
      delete from public.reactions where user_id = v and transmission_id = _tid and type = _type;
    end if;
  elsif _on is null or _on = true then
    insert into public.reactions (user_id, transmission_id, type, variant)
    values (v, _tid, _type, case when _type = 'resonate' then coalesce(_variant, 'resonate') end)
    on conflict (user_id, transmission_id, type) do nothing;
  end if;
  select resonate_count, activate_count, transmit_count, codex_count, reply_count into t from public.transmissions where id = _tid;
  return jsonb_build_object(
    'viewer', coalesce((select jsonb_object_agg(r.type, coalesce(r.variant, 'on')) from public.reactions r where r.user_id = v and r.transmission_id = _tid), '{}'::jsonb),
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count, 'codex', t.codex_count, 'replies', t.reply_count));
end $$;

-- ── transmissions triggers ───────────────────────────────────────────────────────────────────────
-- before insert: + replies are never bursts and inherit a burst's expiry, + a block with the thread's author
-- closes the whole thread, + image descriptions are normalised and bounded.
create or replace function private.transmissions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare par record; lim integer; u text;
begin
  -- Thread structure is derived for every writer, including the automation.
  if new.parent_id is not null then
    select id, root_id, root_author_id, author_id, visibility, community_id, deleted_at, moderation_state, expires_at
      into par from public.transmissions where id = new.parent_id;
    if not found then raise exception 'parent transmission not found or not visible' using errcode = '23503'; end if;
    new.root_id := coalesce(par.root_id, par.id);
    new.root_author_id := coalesce(par.root_author_id, par.author_id);
    new.visibility := par.visibility;
    new.community_id := par.community_id;
    new.is_burst := false;              -- only top-level transmissions can be bursts
    new.expires_at := par.expires_at;   -- replies to a burst disappear with it (expiry is respected in every thread view)
  else
    new.root_id := null;
    new.root_author_id := new.author_id;
  end if;

  if private.is_trusted() then
    return new;
  end if;

  -- Browser writes: server owns timestamps, counters and moderation fields.
  new.created_at := now();
  new.inserted_at := now();
  new.resonate_count := 0; new.activate_count := 0; new.transmit_count := 0;
  new.codex_count := 0; new.dissonance_count := 0; new.reply_count := 0;
  new.pinned := false; new.edited_at := null; new.edit_count := 0; new.deleted_at := null;
  new.moderation_state := 'visible'; new.moderated_at := null; new.moderated_by := null; new.moderation_reason := null;
  new.content := coalesce(new.content, '');

  if new.author_id is distinct from (select auth.uid()) then
    raise exception 'author must be the signed-in user' using errcode = '42501';
  end if;
  if not private.is_active_user(new.author_id) then
    raise exception 'account is not allowed to post right now' using errcode = '42501';
  end if;
  if char_length(btrim(new.content)) = 0 and coalesce(array_length(new.media_urls, 1), 0) = 0 and new.quote_of is null then
    raise exception 'a transmission needs text, media or a quote' using errcode = '22023';
  end if;
  if char_length(new.content) > private.setting_int('content.max_post_chars', 2200) then
    raise exception 'transmission is too long' using errcode = '22001';
  end if;
  if coalesce(array_length(new.media_urls, 1), 0) > 4 then
    raise exception 'at most 4 media items per transmission' using errcode = '22023';
  end if;
  perform private.validate_post_urls(new.media_urls, new.link_url);

  -- Image descriptions: one optional text per media item, trimmed, at most 1,000 characters each.
  new.media_alt := coalesce(new.media_alt, '{}');
  if coalesce(array_ndims(new.media_alt), 1) <> 1 or cardinality(new.media_alt) > coalesce(cardinality(new.media_urls), 0) then
    raise exception 'image descriptions must match the attached media' using errcode = '22023';
  end if;
  new.media_alt := array(select btrim(coalesce(x.a, ''), E' \t\n\r') from unnest(new.media_alt) with ordinality as x(a, i) order by x.i);
  if exists (select 1 from unnest(new.media_alt) a where char_length(a) > 1000) then
    raise exception 'image descriptions can be up to 1,000 characters' using errcode = '22001';
  end if;
  if not exists (select 1 from unnest(new.media_alt) a where a <> '') then new.media_alt := '{}'; end if;

  if new.quote_of is not null and not private.can_view_transmission(new.quote_of, new.author_id) then
    raise exception 'quoted transmission not found' using errcode = '23503';
  end if;
  if new.parent_id is not null then
    null;                               -- inherited from the parent above
  elsif new.is_burst then
    new.expires_at := least(coalesce(new.expires_at, now() + interval '24 hours'), now() + interval '7 days');
  else
    new.expires_at := null;
  end if;

  if new.parent_id is null then
    lim := private.setting_int('limits.posts_per_hour', 30);
    perform private.rate_limit('posts', private.recent_count('posts', new.author_id, interval '1 hour'), lim);
  else
    lim := private.setting_int('limits.replies_per_hour', 120);
    perform private.rate_limit('replies', private.recent_count('replies', new.author_id, interval '1 hour'), lim);
    if par.deleted_at is not null or par.moderation_state <> 'visible' then
      raise exception 'this transmission no longer accepts replies' using errcode = '42501';
    end if;
    -- A block between the replier and the thread's author closes the whole thread, not only direct replies
    -- (the parent may be a third being's reply that the blocked being can still see).
    if new.root_author_id is not null and new.root_author_id <> new.author_id
       and private.is_blocked_pair(new.author_id, new.root_author_id) then
      raise exception 'you cannot reply in this thread' using errcode = '42501';
    end if;
    -- Respect the root author's reply setting (privacy_settings.who_can_reply).
    u := private.who_can(new.root_author_id, 'reply');
    if u is not null and new.author_id <> new.root_author_id then
      if u = 'nobody' then raise exception 'replies are turned off for this transmission' using errcode = '42501'; end if;
      if u in ('following', 'followed') and not private.follows(new.root_author_id, new.author_id) then
        raise exception 'only beings this author follows can reply' using errcode = '42501';
      end if;
    end if;
  end if;
  if new.community_id is not null then
    -- bans apply to posts and replies; membership is required for posts, and for replies in
    -- restricted/private communities (public communities accept replies from anyone, like threads elsewhere)
    if private.is_community_banned(new.community_id, new.author_id) then
      raise exception 'you are banned from this community' using errcode = '42501';
    end if;
    if not private.is_community_member(new.community_id, new.author_id)
       and (new.parent_id is null
            or exists (select 1 from public.communities c where c.id = new.community_id and c.visibility in ('restricted', 'private'))) then
      raise exception 'join the community to post in it' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Mentions of one transmission: rows in public.mentions follow the text (insert and edit). A being is
-- notified once, when their mention row is first created, and only if they allow it and can see the post.
create or replace function private.transmissions_sync_mentions(_id uuid, _author uuid, _content text) returns void
language plpgsql security definer set search_path = '' as $$
declare m text; mid uuid; who text; keep uuid[] := '{}';
begin
  for m in select h from private.extract_mentions(_content) h limit 10 loop
    select p.id into mid from public.profiles p where lower(p.handle) = m;
    continue when mid is null or mid = _author;
    who := private.who_can(mid, 'mention');
    continue when who = 'nobody' or (who in ('following', 'followed') and not private.follows(mid, _author));
    keep := keep || mid;
    insert into public.mentions (transmission_id, mentioned_id) values (_id, mid) on conflict do nothing;
    if found and private.can_view_transmission(_id, mid) then
      perform private.notify(mid, _author, 'mention', 'transmission', _id,
        jsonb_build_object('handle', private.handle_of(_author), 'transmission_id', _id, 'excerpt', left(_content, 140)),
        'mention:' || _id);
    end if;
  end loop;
  delete from public.mentions where transmission_id = _id and mentioned_id <> all (keep);
end $$;
revoke execute on function private.transmissions_sync_mentions(uuid, uuid, text) from public, anon, authenticated;

-- after insert: shared parsers (QA-20), + one notification for the root author about replies deeper in their thread.
create or replace function private.transmissions_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare par record; author_demo boolean;
begin
  select is_demo into author_demo from public.profiles where id = new.author_id;

  if new.parent_id is not null then
    update public.transmissions set reply_count = reply_count + 1 where id = new.parent_id
      returning author_id, parent_id into par;
    perform private.notify(par.author_id, new.author_id,
      case when par.parent_id is null then 'comment' else 'reply' end,
      'transmission', new.id,
      jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'parent_id', new.parent_id,
                         'root_id', new.root_id, 'excerpt', left(new.content, 140)),
      null);
    -- The root author is told about replies deeper in their thread: one notification per replier and thread
    -- (private.notify refreshes it at most every 6 hours and applies blocks, mutes and the "replies" preference).
    -- Skipped when they are the parent's author (notified above) or are @mentioned (notified below).
    if new.root_author_id is not null and new.root_author_id is distinct from new.author_id
       and new.root_author_id is distinct from par.author_id
       and private.can_view_transmission(new.id, new.root_author_id)
       and not exists (select 1 from private.extract_mentions(new.content) h
                         join public.profiles p on lower(p.handle) = h where p.id = new.root_author_id) then
      perform private.notify(new.root_author_id, new.author_id, 'comment', 'transmission', new.id,
        jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'parent_id', new.parent_id,
                           'root_id', new.root_id, 'excerpt', left(new.content, 140), 'thread', true),
        'thread:' || new.root_id || ':' || new.author_id);
    end if;
  else
    update public.profiles set posts_count = posts_count + 1 where id = new.author_id and private.not_deleting(new.author_id);
  end if;

  if new.quote_of is not null
     and private.can_view_transmission(new.id, (select author_id from public.transmissions where id = new.quote_of)) then
    perform private.notify((select author_id from public.transmissions where id = new.quote_of), new.author_id, 'quote',
      'transmission', new.id, jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)), null);
  end if;

  insert into public.transmission_hashtags (transmission_id, tag, created_at)
  select new.id, h, new.created_at from private.extract_hashtags(new.content) h
  on conflict do nothing;

  perform private.transmissions_sync_mentions(new.id, new.author_id, new.content);

  if not coalesce(author_demo, false) then perform private.touch_activity(new.author_id); end if;
  return null;
end $$;

-- before update: + descriptions never outlive their media (author edits and tombstones alike).
create or replace function private.transmissions_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.media_urls is distinct from old.media_urls and new.media_alt is not distinct from old.media_alt then
    new.media_alt := '{}';
  end if;
  if private.is_trusted() then return new; end if;
  if old.deleted_at is not null then raise exception 'deleted transmissions cannot be edited' using errcode = '42501'; end if;
  if new.content is distinct from old.content or new.media_urls is distinct from old.media_urls then
    if old.created_at < now() - make_interval(hours => private.setting_int('content.edit_window_hours', 24)) then
      raise exception 'the edit window for this transmission has closed' using errcode = '42501';
    end if;
    if old.edit_count >= 10 then raise exception 'edit limit reached' using errcode = '42501'; end if;
    if char_length(btrim(coalesce(new.content, ''))) = 0 and coalesce(array_length(new.media_urls, 1), 0) = 0 then
      raise exception 'a transmission needs text or media' using errcode = '22023';
    end if;
    if char_length(coalesce(new.content, '')) > private.setting_int('content.max_post_chars', 2200) then
      raise exception 'transmission is too long' using errcode = '22001';
    end if;
    perform private.record_revision(old.id, old.content, coalesce(old.media_urls, '{}'));
    new.edited_at := now();
    new.edit_count := old.edit_count + 1;
  end if;
  if new.media_urls is distinct from old.media_urls or new.link_url is distinct from old.link_url then
    perform private.validate_post_urls(new.media_urls, new.link_url);
  end if;
  if new.visibility is distinct from old.visibility and old.parent_id is not null then
    raise exception 'replies follow the audience of the original transmission' using errcode = '42501';
  end if;
  if new.pinned and not old.pinned and old.parent_id is not null then
    raise exception 'only top-level transmissions can be pinned' using errcode = '22023';
  end if;
  return new;
end $$;

-- after update: an edit re-reads hashtags with the same rule as an insert (Unicode tags, no "foo#bar") and re-syncs mentions.
create or replace function private.transmissions_after_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility is distinct from old.visibility and new.parent_id is null then
    update public.transmissions set visibility = new.visibility where root_id = new.id and visibility <> new.visibility;
  end if;
  if new.pinned and not old.pinned then
    update public.transmissions set pinned = false where author_id = new.author_id and pinned and id <> new.id;
  end if;
  if new.content is distinct from old.content then
    delete from public.transmission_hashtags where transmission_id = new.id;
    insert into public.transmission_hashtags (transmission_id, tag, created_at)
    select new.id, h, new.created_at from private.extract_hashtags(new.content) h
    on conflict do nothing;
    perform private.transmissions_sync_mentions(new.id, new.author_id, case when new.deleted_at is null then new.content else '' end);
  end if;
  if new.deleted_at is not null and old.deleted_at is null and new.parent_id is null then
    update public.profiles set posts_count = greatest(0, posts_count - 1) where id = new.author_id and private.not_deleting(new.author_id);
  end if;
  return null;
end $$;

-- ── 5. create_transmission: one request, one transaction (QA-07) ─────────────────────────────────
-- SECURITY INVOKER: the insert runs as the caller, so RLS, column grants and the before-insert trigger
-- (author, limits, audience, community rules) apply exactly as for a direct insert. `_id` is chosen by the
-- client once per composed post: sending it again returns the existing post instead of creating another.
-- A poll is attached in the same transaction; if it is invalid nothing is published.
create or replace function public.create_transmission(
  _id uuid,
  _content text,
  _media_urls text[] default '{}',
  _media_alt text[] default '{}',
  _frequency_tag public.frequency_tag_type default 'StarMessage',
  _visibility text default 'public',
  _parent_id uuid default null,
  _quote_of uuid default null,
  _community_id uuid default null,
  _link_url text default null,
  _is_burst boolean default false,
  _post_type text default null,
  _poll_options text[] default null,
  _poll_closes_at timestamptz default null
) returns jsonb language plpgsql set search_path = '' as $$
declare v uuid := (select auth.uid()); tid uuid := coalesce(_id, gen_random_uuid()); owner uuid;
        media text[] := coalesce(_media_urls, '{}'); has_poll boolean := _poll_options is not null; ptype text;
begin
  if v is null then raise exception 'sign in to post' using errcode = '28000'; end if;

  -- retry of a post that already went through (the author always sees their own rows)
  select author_id into owner from public.transmissions where id = tid;
  if found then
    if owner = v then return jsonb_build_object('id', tid, 'duplicate', true); end if;
    raise exception 'this transmission id is already in use' using errcode = '23505';
  end if;

  if has_poll then
    if _parent_id is not null then raise exception 'replies cannot carry a poll' using errcode = '22023'; end if;
    if cardinality(media) > 0 then raise exception 'a poll cannot be combined with media' using errcode = '22023'; end if;
    if coalesce(_is_burst, false) then raise exception 'a burst cannot carry a poll' using errcode = '22023'; end if;
    if coalesce(array_length(_poll_options, 1), 0) not between 2 and 4 then raise exception 'polls have 2–4 options' using errcode = '22023'; end if;
    if exists (select 1 from unnest(_poll_options) o where char_length(btrim(coalesce(o, ''))) = 0) then
      raise exception 'poll options cannot be empty' using errcode = '22023';
    end if;
    if exists (select 1 from unnest(_poll_options) o where char_length(btrim(o)) > 80) then
      raise exception 'poll options can be up to 80 characters' using errcode = '22001';
    end if;
  end if;

  ptype := coalesce(nullif(btrim(coalesce(_post_type, '')), ''),
    case when _quote_of is not null then 'quote'
         when exists (select 1 from unnest(media) u where u ~* '\.(mp4|webm|mov)(\?|$)') then 'video'
         when cardinality(media) > 0 then 'image'
         else 'text' end);

  begin
    insert into public.transmissions (id, author_id, content, media_urls, media_alt, frequency_tag, visibility, parent_id,
                                      quote_of, community_id, link_url, is_burst, post_type)
    values (tid, v, coalesce(_content, ''), media, coalesce(_media_alt, '{}'), coalesce(_frequency_tag, 'StarMessage'),
            coalesce(_visibility, 'public'), _parent_id, _quote_of, _community_id, _link_url, coalesce(_is_burst, false), ptype);
  exception when unique_violation then
    -- a concurrent retry with the same id won the race
    select author_id into owner from public.transmissions where id = tid;
    if owner = v then return jsonb_build_object('id', tid, 'duplicate', true); end if;
    raise exception 'this transmission id is already in use' using errcode = '23505';
  end;

  if has_poll then
    perform public.create_poll(tid, _poll_options, _poll_closes_at);
  end if;
  return jsonb_build_object('id', tid, 'duplicate', false);
end $$;
revoke execute on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz) from public, anon;
grant execute on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz) to authenticated;

notify pgrst, 'reload schema';
