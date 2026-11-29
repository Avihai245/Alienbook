-- Rollback of 20261130000400_content_stories.sql. Restores the previous function bodies (post_json,
-- get_bursts, toggle_reaction and the transmissions triggers as they were after 000910) and removes the
-- new RPCs. Keeps data: public.story_views and transmissions.media_alt stay in place, unreadable/unused
-- (no grants, no policies), so a later forward run finds every row again. Re-runnable.
drop function if exists public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz);
drop function if exists public.get_story_viewers(uuid, integer, timestamptz, uuid);
drop function if exists public.record_story_view(uuid);
drop function if exists public.get_my_bursts(integer, timestamptz, uuid);

do $$ begin
  if to_regclass('public.story_views') is not null then
    drop policy if exists "story_views: own views" on public.story_views;
    drop policy if exists "story_views: author sees viewers" on public.story_views;
    revoke all on public.story_views from public, anon, authenticated;
  end if;
end $$;
drop index if exists public.idx_transmissions_bursts_author;

alter table public.transmissions drop constraint if exists transmissions_media_alt_check;
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'transmissions' and column_name = 'media_alt') then
    revoke select (media_alt), insert (media_alt) on public.transmissions from anon, authenticated;
  end if;
end $$;

-- previous bodies (copied from the database before 000400 was applied)
CREATE OR REPLACE FUNCTION private.post_json(t transmissions, _viewer uuid, _depth integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.toggle_reaction(_tid uuid, _type reaction_type, _variant text DEFAULT NULL::text, _on boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$
;

CREATE OR REPLACE FUNCTION public.get_bursts(_limit integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(private.post_json(x.row, (select auth.uid())) order by
           (x.author_id = (select auth.uid())) desc, private.viewer_follows(x.author_id) desc, x.created_at desc), '[]'::jsonb)
    from (select t as row, t.author_id, t.created_at from public.transmissions t
           where t.is_burst and t.expires_at > now() and t.parent_id is null and t.deleted_at is null
           order by t.created_at desc limit least(greatest(_limit, 1), 120)) x;
$function$
;

CREATE OR REPLACE FUNCTION private.transmissions_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare par record; lim integer; u text;
begin
  -- Thread structure is derived for every writer, including the automation.
  if new.parent_id is not null then
    select id, root_id, root_author_id, author_id, visibility, community_id, deleted_at, moderation_state
      into par from public.transmissions where id = new.parent_id;
    if not found then raise exception 'parent transmission not found or not visible' using errcode = '23503'; end if;
    new.root_id := coalesce(par.root_id, par.id);
    new.root_author_id := coalesce(par.root_author_id, par.author_id);
    new.visibility := par.visibility;
    new.community_id := par.community_id;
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
  if new.quote_of is not null and not private.can_view_transmission(new.quote_of, new.author_id) then
    raise exception 'quoted transmission not found' using errcode = '23503';
  end if;
  if new.is_burst then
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
end $function$
;

CREATE OR REPLACE FUNCTION private.transmissions_after_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare par record; m text; mid uuid; author_demo boolean; who text;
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
  else
    update public.profiles set posts_count = posts_count + 1 where id = new.author_id and private.not_deleting(new.author_id);
  end if;

  if new.quote_of is not null
     and private.can_view_transmission(new.id, (select author_id from public.transmissions where id = new.quote_of)) then
    perform private.notify((select author_id from public.transmissions where id = new.quote_of), new.author_id, 'quote',
      'transmission', new.id, jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)), null);
  end if;

  insert into public.transmission_hashtags (transmission_id, tag, created_at)
  select new.id, left(lower(x[2]), 50), new.created_at from regexp_matches(new.content, '(^|[^[:alnum:]_&/̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯])#([[:alnum:]_̀-ͯ҃-҉֑-ׇؐ-ًؚ-ٰٟۖ-ۭऀ-ःऺ-ॏ॑-ॗॢ-ॣঁ-ঃ়-ৗัิ-ฺ็-๎᪰-᫿᷀-᷿⃐-⃿︠-︯]{1,50})', 'g') x
  on conflict do nothing;

  for m in select distinct lower(x[1]) from regexp_matches(new.content, '@([A-Za-z0-9_]{2,30})', 'g') x limit 10 loop
    select p.id into mid from public.profiles p where lower(p.handle) = m;
    continue when mid is null or mid = new.author_id;
    who := private.who_can(mid, 'mention');
    continue when who = 'nobody' or (who in ('following','followed') and not private.follows(mid, new.author_id));
    insert into public.mentions (transmission_id, mentioned_id) values (new.id, mid) on conflict do nothing;
    if private.can_view_transmission(new.id, mid) then
      perform private.notify(mid, new.author_id, 'mention', 'transmission', new.id,
        jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)),
        'mention:' || new.id);
    end if;
  end loop;

  if not coalesce(author_demo, false) then perform private.touch_activity(new.author_id); end if;
  return null;
end $function$
;

CREATE OR REPLACE FUNCTION private.transmissions_before_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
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
end $function$
;

CREATE OR REPLACE FUNCTION private.transmissions_after_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    select new.id, lower(x[1]), new.created_at from regexp_matches(new.content, '#([A-Za-z0-9_]{1,50})', 'g') x
    on conflict do nothing;
  end if;
  if new.deleted_at is not null and old.deleted_at is null and new.parent_id is null then
    update public.profiles set posts_count = greatest(0, posts_count - 1) where id = new.author_id and private.not_deleting(new.author_id);
  end if;
  return null;
end $function$
;


drop function if exists private.transmissions_sync_mentions(uuid, uuid, text);
drop function if exists private.story_view_count(uuid, uuid);
drop function if exists private.extract_mentions(text);
drop function if exists private.extract_hashtags(text);
drop function if exists private.media_alt_ok(text[]);

notify pgrst, 'reload schema';
