-- Alienbook production readiness — migration 3/8: helpers and integrity triggers
-- Design rules
--  * BEFORE triggers are SECURITY INVOKER so `current_user` is the real API role. Requests from the
--    browser run as anon/authenticated and get normalised + validated; trusted writers (postgres —
--    the daily automation — service_role and SECURITY DEFINER RPCs) pass through unchanged.
--  * AFTER triggers are SECURITY DEFINER because they maintain rows the caller cannot write
--    (counters, notifications). They never trust client input beyond the inserted row.
--  * Every side effect is idempotent (on conflict / dedupe keys) so retries never double count.
-- Rollback: supabase/rollback/20261129000200_integrity_triggers.down.sql

-- ───────────────────────────── helpers ──────────────────────────────
create or replace function private.is_trusted() returns boolean
language sql stable set search_path = '' as $$
  select current_user not in ('anon', 'authenticated');
$$;

-- During account deletion the profile row is about to disappear; counter triggers must not update
-- it (a second update would re-check the auth.users foreign key against an already-deleted row).
create or replace function private.not_deleting(_uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select _uid is not null and _uid::text is distinct from nullif(current_setting('ab.deleting_profile', true), '');
$$;

create or replace function private.setting_int(_key text, _default integer) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::integer from public.app_settings where key = _key), _default);
$$;

create or replace function private.setting_bool(_key text, _default boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (value #>> '{}')::boolean from public.app_settings where key = _key), _default);
$$;

create or replace function private.has_role(_uid uuid, _roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select _uid is not null and (
    exists (select 1 from public.user_roles r where r.user_id = _uid and r.role::text = any(_roles))
    or ('admin' = any(_roles) and exists (select 1 from public.profiles p where p.id = _uid and p.is_admin))
  );
$$;

create or replace function private.mfa_ok() returns boolean
language sql stable set search_path = '' as $$
  select not private.setting_bool('security.require_staff_mfa', true)
      or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

-- Staff with one of the given roles AND (when required) an MFA-verified session.
create or replace function private.is_staff(_roles text[] default array['super_admin','admin','moderator','support'])
returns boolean language sql stable set search_path = '' as $$
  select private.has_role((select auth.uid()), _roles) and private.mfa_ok();
$$;

create or replace function private.is_active_user(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
     where p.id = _uid
       and (p.account_status = 'active'
            or (p.account_status = 'suspended' and p.suspended_until is not null and p.suspended_until < now()))
  );
$$;

create or replace function private.is_blocked_pair(_a uuid, _b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _a is not null and _b is not null and exists (
    select 1 from public.blocks b
     where (b.blocker_id = _a and b.blocked_id = _b) or (b.blocker_id = _b and b.blocked_id = _a)
  );
$$;

create or replace function private.viewer_blocked_with(_other uuid) returns boolean
language sql stable set search_path = '' as $$
  select private.is_blocked_pair((select auth.uid()), _other);
$$;

create or replace function private.follows(_follower uuid, _following uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _follower is not null and exists (
    select 1 from public.follows f where f.follower_id = _follower and f.following_id = _following
  );
$$;

create or replace function private.viewer_follows(_author uuid) returns boolean
language sql stable set search_path = '' as $$
  select private.follows((select auth.uid()), _author);
$$;

create or replace function private.author_is_protected(_author uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_protected from public.profiles p where p.id = _author), false);
$$;

create or replace function private.is_community_member(_community uuid, _uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select _uid is not null and exists (
    select 1 from public.community_members m where m.community_id = _community and m.user_id = _uid
  );
$$;

-- Community content is readable when the community is public/restricted, or the viewer is a member.
create or replace function private.community_readable(_community uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.communities c
     where c.id = _community
       and c.status <> 'suspended'
       and (c.visibility in ('public', 'restricted') or private.is_community_member(c.id, (select auth.uid())))
  );
$$;

-- Same rule as the transmissions SELECT policy, for a single row by id (used by write paths).
create or replace function private.can_view_transmission(_tid uuid, _viewer uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transmissions t
     where t.id = _tid
       and (
         t.author_id = _viewer
         or (
           t.moderation_state = 'visible'
           and (t.expires_at is null or t.expires_at > now())
           and (t.community_id is null or exists (
                 select 1 from public.communities c where c.id = t.community_id and c.status <> 'suspended'
                   and (c.visibility in ('public','restricted') or private.is_community_member(c.id, _viewer))))
           and (
             (t.visibility = 'public' and not private.author_is_protected(t.root_author_id))
             or t.root_author_id = _viewer
             or private.follows(_viewer, t.root_author_id)
           )
           and not private.is_blocked_pair(_viewer, t.author_id)
         )
       )
  );
$$;

create or replace function private.who_can(_uid uuid, _what text) returns text
language sql stable security definer set search_path = '' as $$
  select case _what when 'reply' then ps.who_can_reply when 'mention' then ps.who_can_mention when 'dm' then ps.who_can_dm end
    from public.privacy_settings ps where ps.user_id = _uid;
$$;

create or replace function private.is_community_banned(_community uuid, _uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.community_bans b where b.community_id = _community and b.user_id = _uid);
$$;

create or replace function private.rate_limit(_what text, _count bigint, _limit integer) returns void
language plpgsql set search_path = '' as $$
begin
  if _count >= _limit then
    raise exception 'rate_limited: too many % — please slow down', _what using errcode = 'P0429';
  end if;
end $$;

create or replace function private.recent_count(_table text, _uid uuid, _window interval) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare n bigint;
begin
  case _table
    when 'posts' then select count(*) into n from public.transmissions where author_id = _uid and parent_id is null and inserted_at > now() - _window;
    when 'replies' then select count(*) into n from public.transmissions where author_id = _uid and parent_id is not null and inserted_at > now() - _window;
    when 'reactions' then select count(*) into n from public.reactions where user_id = _uid and created_at > now() - _window;
    when 'follows' then select count(*) into n from public.follows where follower_id = _uid and inserted_at > now() - _window;
    when 'reports' then select count(*) into n from public.reports where reporter_id = _uid and created_at > now() - _window;
    when 'messages' then select count(*) into n from public.messages where sender_id = _uid and created_at > now() - _window;
    else n := 0;
  end case;
  return n;
end $$;

create or replace function private.touch_activity(_uid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.user_activity_days (user_id, day) values (_uid, (now() at time zone 'utc')::date)
  on conflict (user_id, day) do update set actions = public.user_activity_days.actions + 1;
  update public.profiles set last_active_at = now() where id = _uid and private.not_deleting(_uid) and (last_active_at is null or last_active_at < now() - interval '5 minutes');
$$;

-- Notification fan-in with preferences, blocks, demo recipients and dedupe handled in one place.
create or replace function private.notify(_recipient uuid, _actor uuid, _type text, _entity_type text,
                                          _entity_id uuid, _payload jsonb, _dedupe text) returns void
language plpgsql security definer set search_path = '' as $$
declare pref boolean := true; rec record;
begin
  if _recipient is null or _recipient = _actor then return; end if;
  select is_demo, account_status into rec from public.profiles where id = _recipient;
  if not found or rec.is_demo then return; end if;               -- automated demo beings never read notifications
  if _actor is not null and private.is_blocked_pair(_recipient, _actor) then return; end if;
  if _actor is not null and exists (select 1 from public.mutes m where m.muter_id = _recipient and m.target_type = 'being' and m.target = _actor::text) then return; end if;
  select case _type
           when 'new_follower' then np.follows when 'follow_request' then np.follows when 'follow_accept' then np.follows
           when 'reaction' then np.reactions when 'activate' then np.reactions
           when 'comment' then np.replies when 'reply' then np.replies
           when 'mention' then np.mentions
           when 'repost' then np.reposts when 'quote' then np.reposts
           when 'message' then np.messages
           when 'community' then np.communities
           else true end
    into pref from public.notification_preferences np where np.user_id = _recipient;
  if pref is false then return; end if;
  insert into public.notifications (user_id, actor_id, type, entity_type, entity_id, payload, dedupe_key)
  values (_recipient, _actor, _type, _entity_type, _entity_id, coalesce(_payload, '{}'::jsonb), _dedupe)
  on conflict (user_id, dedupe_key) where dedupe_key is not null
  do update set created_at = now(), read = false, read_at = null, payload = excluded.payload
   where public.notifications.type in ('message', 'message_request') or public.notifications.created_at < now() - interval '6 hours';
end $$;

create or replace function private.handle_of(_uid uuid) returns text
language sql stable security definer set search_path = '' as $$ select handle from public.profiles where id = _uid $$;

-- ─────────────────────────── transmissions ──────────────────────────
create or replace function private.transmissions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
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
  foreach u in array coalesce(new.media_urls, '{}') loop
    if u !~ '^https://' and u !~ '^http://(127\.0\.0\.1|localhost)(:[0-9]+)?/' then
      raise exception 'media must be an https URL' using errcode = '22023';
    end if;
  end loop;
  if new.link_url is not null and new.link_url !~ '^https?://' then
    raise exception 'link must be an http(s) URL' using errcode = '22023';
  end if;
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
  if new.community_id is not null and new.parent_id is null then
    if not private.is_community_member(new.community_id, new.author_id) then
      raise exception 'join the community to post in it' using errcode = '42501';
    end if;
    if private.is_community_banned(new.community_id, new.author_id) then
      raise exception 'you are banned from this community' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create or replace function private.transmissions_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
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

  if new.quote_of is not null then
    perform private.notify((select author_id from public.transmissions where id = new.quote_of), new.author_id, 'quote',
      'transmission', new.id, jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)), null);
  end if;

  insert into public.transmission_hashtags (transmission_id, tag, created_at)
  select new.id, lower(x[1]), new.created_at from regexp_matches(new.content, '#([A-Za-z0-9_]{1,50})', 'g') x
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
end $$;

create or replace function private.transmissions_after_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.parent_id is not null then
    update public.transmissions set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
  elsif old.deleted_at is null then
    update public.profiles set posts_count = greatest(0, posts_count - 1) where id = old.author_id and private.not_deleting(old.author_id);
  end if;
  return null;
end $$;

create or replace function private.transmissions_before_update() returns trigger
language plpgsql set search_path = '' as $$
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
    insert into public.transmission_revisions (transmission_id, content, media_urls) values (old.id, old.content, coalesce(old.media_urls, '{}'));
    new.edited_at := now();
    new.edit_count := old.edit_count + 1;
  end if;
  if new.visibility is distinct from old.visibility and old.parent_id is not null then
    raise exception 'replies follow the audience of the original transmission' using errcode = '42501';
  end if;
  if new.pinned and not old.pinned and old.parent_id is not null then
    raise exception 'only top-level transmissions can be pinned' using errcode = '22023';
  end if;
  return new;
end $$;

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
    select new.id, lower(x[1]), new.created_at from regexp_matches(new.content, '#([A-Za-z0-9_]{1,50})', 'g') x
    on conflict do nothing;
  end if;
  if new.deleted_at is not null and old.deleted_at is null and new.parent_id is null then
    update public.profiles set posts_count = greatest(0, posts_count - 1) where id = new.author_id and private.not_deleting(new.author_id);
  end if;
  return null;
end $$;

drop trigger if exists transmissions_before_insert on public.transmissions;
create trigger transmissions_before_insert before insert on public.transmissions for each row execute function private.transmissions_before_insert();
drop trigger if exists transmissions_after_insert on public.transmissions;
create trigger transmissions_after_insert after insert on public.transmissions for each row execute function private.transmissions_after_insert();
drop trigger if exists transmissions_after_delete on public.transmissions;
create trigger transmissions_after_delete after delete on public.transmissions for each row execute function private.transmissions_after_delete();
drop trigger if exists transmissions_before_update on public.transmissions;
create trigger transmissions_before_update before update on public.transmissions for each row execute function private.transmissions_before_update();
drop trigger if exists transmissions_after_update on public.transmissions;
create trigger transmissions_after_update after update on public.transmissions for each row execute function private.transmissions_after_update();

-- ───────────────────────────── reactions ────────────────────────────
create or replace function private.reactions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare t record;
begin
  if new.type <> 'resonate' then new.variant := null; end if;
  if private.is_trusted() then return new; end if;
  new.created_at := now();
  if new.user_id is distinct from (select auth.uid()) then raise exception 'reactions belong to the signed-in user' using errcode = '42501'; end if;
  if not private.is_active_user(new.user_id) then raise exception 'account is not allowed to react right now' using errcode = '42501'; end if;
  perform private.rate_limit('reactions', private.recent_count('reactions', new.user_id, interval '1 hour'), private.setting_int('limits.reactions_per_hour', 600));
  if not private.can_view_transmission(new.transmission_id, new.user_id) then
    raise exception 'transmission not found' using errcode = '23503';
  end if;
  select deleted_at into t from public.transmissions where id = new.transmission_id;
  if t.deleted_at is not null then raise exception 'transmission was deleted' using errcode = '42501'; end if;
  return new;
end $$;

create or replace function private.reactions_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tr record; actor_demo boolean;
begin
  select author_id, parent_id, root_id into tr from public.transmissions where id = new.transmission_id;
  -- Resonate and Dissonance are opposite signals: keep at most one of them per being and post.
  if new.type = 'resonate' then
    delete from public.reactions where user_id = new.user_id and transmission_id = new.transmission_id and type = 'dissonance';
  elsif new.type = 'dissonance' then
    delete from public.reactions where user_id = new.user_id and transmission_id = new.transmission_id and type = 'resonate';
  end if;
  if new.type in ('resonate', 'transmit', 'activate') then
    perform private.notify(tr.author_id, new.user_id,
      case new.type when 'transmit' then 'repost' when 'activate' then 'activate' else 'reaction' end,
      'transmission', new.transmission_id,
      jsonb_build_object('handle', private.handle_of(new.user_id), 'transmission_id', new.transmission_id,
                         'reaction', new.type, 'variant', new.variant, 'root_id', tr.root_id),
      new.type || ':' || new.transmission_id || ':' || new.user_id);
  end if;
  select is_demo into actor_demo from public.profiles where id = new.user_id;
  if not coalesce(actor_demo, false) then perform private.touch_activity(new.user_id); end if;
  return null;
end $$;

drop trigger if exists reactions_before_insert on public.reactions;
create trigger reactions_before_insert before insert on public.reactions for each row execute function private.reactions_before_insert();
drop trigger if exists reactions_after_insert on public.reactions;
create trigger reactions_after_insert after insert on public.reactions for each row execute function private.reactions_after_insert();

-- ───────────────────────────── follows ──────────────────────────────
create or replace function private.follows_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  new.created_at := now(); new.inserted_at := now();
  if new.follower_id is distinct from (select auth.uid()) then raise exception 'you can only follow as yourself' using errcode = '42501'; end if;
  if not private.is_active_user(new.follower_id) then raise exception 'account is not allowed to follow right now' using errcode = '42501'; end if;
  perform private.rate_limit('follows', private.recent_count('follows', new.follower_id, interval '1 hour'), private.setting_int('limits.follows_per_hour', 120));
  if private.is_blocked_pair(new.follower_id, new.following_id) then raise exception 'cannot follow this being' using errcode = '42501'; end if;
  if private.author_is_protected(new.following_id) then
    raise exception 'this account is protected — send a follow request' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.follows_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor_demo boolean;
begin
  if tg_op = 'INSERT' then
    update public.profiles set followers_count = followers_count + 1 where id = new.following_id and private.not_deleting(new.following_id);
    update public.profiles set following_count = following_count + 1 where id = new.follower_id and private.not_deleting(new.follower_id);
    delete from public.follow_requests where requester_id = new.follower_id and target_id = new.following_id;
    perform private.notify(new.following_id, new.follower_id, 'new_follower', 'profile', new.follower_id,
      jsonb_build_object('handle', private.handle_of(new.follower_id)), 'follow:' || new.follower_id);
    select is_demo into actor_demo from public.profiles where id = new.follower_id;
    if not coalesce(actor_demo, false) then perform private.touch_activity(new.follower_id); end if;
  else
    update public.profiles set followers_count = greatest(0, followers_count - 1) where id = old.following_id and private.not_deleting(old.following_id);
    update public.profiles set following_count = greatest(0, following_count - 1) where id = old.follower_id and private.not_deleting(old.follower_id);
  end if;
  return null;
end $$;

drop trigger if exists follows_before_insert on public.follows;
create trigger follows_before_insert before insert on public.follows for each row execute function private.follows_before_insert();
drop trigger if exists follows_after_change on public.follows;
create trigger follows_after_change after insert or delete on public.follows for each row execute function private.follows_after_change();

-- ───────────────────── blocks, privacy, protected ───────────────────
create or replace function private.blocks_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and following_id = new.blocked_id)
                                or (follower_id = new.blocked_id and following_id = new.blocker_id);
  delete from public.follow_requests where (requester_id = new.blocker_id and target_id = new.blocked_id)
                                        or (requester_id = new.blocked_id and target_id = new.blocker_id);
  return null;
end $$;
drop trigger if exists blocks_after_insert on public.blocks;
create trigger blocks_after_insert after insert on public.blocks for each row execute function private.blocks_after_insert();

create or replace function private.blocks_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if new.blocker_id = new.blocked_id then raise exception 'you cannot block yourself' using errcode = '22023'; end if;
  new.created_at := now();
  return new;
end $$;
drop trigger if exists blocks_before_insert on public.blocks;
create trigger blocks_before_insert before insert on public.blocks for each row execute function private.blocks_before_insert();

create or replace function private.privacy_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set is_protected = new.protected_account where id = new.user_id and is_protected <> new.protected_account;
  if tg_op = 'UPDATE' and old.protected_account and not new.protected_account then
    -- Unprotecting an account approves pending requests, as on X.
    insert into public.follows (follower_id, following_id)
    select requester_id, target_id from public.follow_requests where target_id = new.user_id
    on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists privacy_after_change on public.privacy_settings;
create trigger privacy_after_change after insert or update on public.privacy_settings for each row execute function private.privacy_after_change();

-- ───────────────────────────── profiles ─────────────────────────────
create or replace function private.profiles_before_update() returns trigger
language plpgsql set search_path = '' as $$
declare reserved text[] := array['admin','administrator','alienbook','support','help','root','system','moderator','mod','staff','official','security','api','www','settings','explore','feed','auth','login','signup','profile','post','null','undefined','ali'];
begin
  if private.is_trusted() then return new; end if;
  if new.handle is distinct from old.handle then
    new.handle := lower(btrim(new.handle));
    if new.handle !~ '^[a-z0-9_]{3,20}$' then raise exception 'handles are 3–20 characters: letters, numbers and _' using errcode = '22023'; end if;
    if new.handle = any(reserved) then raise exception 'that handle is reserved' using errcode = '22023'; end if;
    if old.handle_changed_at is not null and old.handle_changed_at > now() - interval '7 days' and old.onboarding_complete then
      raise exception 'you can change your handle once a week' using errcode = '42501';
    end if;
    new.handle_changed_at := now();
  end if;
  new.display_name := btrim(new.display_name);
  if char_length(new.display_name) = 0 or char_length(new.display_name) > 50 then raise exception 'display name must be 1–50 characters' using errcode = '22023'; end if;
  if new.bio is not null and char_length(new.bio) > 280 then raise exception 'bio is limited to 280 characters' using errcode = '22001'; end if;
  if new.profile_link is not null and new.profile_link <> '' and new.profile_link !~ '^https?://' then raise exception 'link must start with http(s)://' using errcode = '22023'; end if;
  if new.avatar_url is not null and new.avatar_url !~ '^https?://' then raise exception 'avatar must be an http(s) URL' using errcode = '22023'; end if;
  if new.banner_url is not null and new.banner_url !~ '^https?://' then raise exception 'cover must be an http(s) URL' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(new.links, '[]')) l
              where jsonb_typeof(l) <> 'object' or coalesce(l->>'url', '') !~ '^https?://' or char_length(coalesce(l->>'label', '')) > 40) then
    raise exception 'each link needs a label (≤40 chars) and an http(s) URL' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update before update on public.profiles for each row execute function private.profiles_before_update();

-- Account deletion keeps other beings' replies intact: posts that others replied under become
-- tombstones ("This transmission was deleted") with no content; everything else is removed.
alter table public.transmissions alter column author_id drop not null;
alter table public.transmissions drop constraint if exists transmissions_author_id_fkey;
alter table public.transmissions add constraint transmissions_author_id_fkey
  foreign key (author_id) references public.profiles(id) on delete set null;

create or replace function private.profiles_before_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('ab.deleting_profile', old.id::text, true);
  with recursive descendants as (
    select t.id as anc, c.id, c.author_id from public.transmissions t join public.transmissions c on c.parent_id = t.id where t.author_id = old.id
    union all
    select d.anc, c.id, c.author_id from descendants d join public.transmissions c on c.parent_id = d.id
  ), keep as (select distinct anc from descendants where author_id is distinct from old.id)
  update public.transmissions t set content = '', media_urls = '{}', link_url = null, deleted_at = coalesce(t.deleted_at, now()), pinned = false
    from keep where t.id = keep.anc;
  -- Every remaining post of this being has only this being's own descendants, so one statement
  -- satisfies the parent_id foreign key (checked at statement end).
  delete from public.transmissions t where t.author_id = old.id and t.deleted_at is null;
  return old;
end $$;
drop trigger if exists profiles_before_delete on public.profiles;
create trigger profiles_before_delete before delete on public.profiles for each row execute function private.profiles_before_delete();

-- ───────────────────────────── messaging ────────────────────────────
create or replace function private.messages_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare other uuid; st text;
begin
  if private.is_trusted() then return new; end if;
  new.created_at := now();
  if new.sender_id is distinct from (select auth.uid()) then raise exception 'messages are sent as yourself' using errcode = '42501'; end if;
  if not private.is_active_user(new.sender_id) then raise exception 'account is not allowed to message right now' using errcode = '42501'; end if;
  perform private.rate_limit('messages', private.recent_count('messages', new.sender_id, interval '1 hour'), private.setting_int('limits.messages_per_hour', 300));
  for other, st in select cm.user_id, cm.request_state from public.conversation_members cm where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id loop
    if private.is_blocked_pair(new.sender_id, other) and (select type from public.conversations where id = new.conversation_id) = 'dm' then
      raise exception 'you cannot message this being' using errcode = '42501';
    end if;
    if st = 'declined' and (select type from public.conversations where id = new.conversation_id) = 'dm' then
      raise exception 'this being declined your message request' using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;

create or replace function private.messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  -- A reply accepts a pending request.
  update public.conversation_members set request_state = 'accepted'
   where conversation_id = new.conversation_id and user_id = new.sender_id and request_state = 'pending';
  update public.conversation_members set last_read_at = new.created_at
   where conversation_id = new.conversation_id and user_id = new.sender_id;
  for m in select user_id, request_state from public.conversation_members where conversation_id = new.conversation_id and user_id <> new.sender_id loop
    perform private.notify(m.user_id, new.sender_id, case when m.request_state = 'pending' then 'message_request' else 'message' end,
      'conversation', new.conversation_id,
      jsonb_build_object('handle', private.handle_of(new.sender_id), 'conversation_id', new.conversation_id),
      'message:' || new.conversation_id);
  end loop;
  perform private.touch_activity(new.sender_id);
  return null;
end $$;

drop trigger if exists messages_before_insert on public.messages;
create trigger messages_before_insert before insert on public.messages for each row execute function private.messages_before_insert();
drop trigger if exists messages_after_insert on public.messages;
create trigger messages_after_insert after insert on public.messages for each row execute function private.messages_after_insert();

-- ─────────────────────────── communities ────────────────────────────
create or replace function private.community_members_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare c record;
begin
  if private.is_trusted() then return new; end if;
  -- Closes a privilege escalation: members could previously insert themselves as 'mod'/'owner'.
  new.role := 'member';
  new.created_at := now();
  if new.user_id is distinct from (select auth.uid()) then raise exception 'join as yourself' using errcode = '42501'; end if;
  select visibility, status into c from public.communities where id = new.community_id;
  if not found or c.status <> 'active' then raise exception 'community is not accepting members' using errcode = '42501'; end if;
  if c.visibility <> 'public' then raise exception 'this community requires approval — send a join request' using errcode = '42501'; end if;
  if private.is_community_banned(new.community_id, new.user_id) then
    raise exception 'you are banned from this community' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.community_members_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.communities set member_count = member_count + 1 where id = new.community_id;
    delete from public.community_join_requests where community_id = new.community_id and user_id = new.user_id;
  else
    update public.communities set member_count = greatest(0, member_count - 1) where id = old.community_id;
  end if;
  return null;
end $$;

create or replace function private.community_members_before_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return coalesce(new, old); end if;
  if tg_op = 'UPDATE' then
    if old.role = 'owner' or new.role = 'owner' then raise exception 'ownership is transferred by the owner only' using errcode = '42501'; end if;
    if new.user_id <> old.user_id or new.community_id <> old.community_id then raise exception 'invalid change' using errcode = '42501'; end if;
    return new;
  end if;
  if old.role = 'owner' then raise exception 'the owner cannot leave — transfer ownership first' using errcode = '42501'; end if;
  return old;
end $$;

drop trigger if exists community_members_before_insert on public.community_members;
create trigger community_members_before_insert before insert on public.community_members for each row execute function private.community_members_before_insert();
drop trigger if exists community_members_before_change on public.community_members;
create trigger community_members_before_change before update or delete on public.community_members for each row execute function private.community_members_before_change();
drop trigger if exists community_members_after_change on public.community_members;
create trigger community_members_after_change after insert or delete on public.community_members for each row execute function private.community_members_after_change();

create or replace function private.communities_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  new.created_at := now(); new.status := 'active'; new.member_count := 0;
  if new.owner_id is distinct from (select auth.uid()) then raise exception 'you own the communities you create' using errcode = '42501'; end if;
  if not private.is_active_user(new.owner_id) then raise exception 'account is not allowed to create communities right now' using errcode = '42501'; end if;
  new.slug := lower(btrim(new.slug));
  if new.slug !~ '^[a-z0-9][a-z0-9-]{2,40}$' then raise exception 'community address: 3–41 lowercase letters, numbers or -' using errcode = '22023'; end if;
  if char_length(btrim(new.name)) not between 3 and 60 then raise exception 'community name must be 3–60 characters' using errcode = '22023'; end if;
  if (select count(*) from public.communities where owner_id = new.owner_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'rate_limited: you can create 3 communities per day' using errcode = 'P0429';
  end if;
  return new;
end $$;
create or replace function private.communities_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.community_members (community_id, user_id, role) values (new.id, new.owner_id, 'owner')
  on conflict (community_id, user_id) do update set role = 'owner';
  return null;
end $$;
drop trigger if exists communities_before_insert on public.communities;
create trigger communities_before_insert before insert on public.communities for each row execute function private.communities_before_insert();
-- Deleting a private community must not turn its members' posts public (community_id → NULL).
create or replace function private.communities_before_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'private' then
    update public.transmissions set visibility = 'followers' where community_id = old.id and visibility = 'public' and parent_id is null;
  end if;
  return old;
end $$;
drop trigger if exists communities_before_delete on public.communities;
create trigger communities_before_delete before delete on public.communities for each row execute function private.communities_before_delete();

-- When an account is deleted, its communities pass to the longest-standing moderator/member
-- instead of being cascade-deleted with everyone else's posts.
create or replace function private.auth_user_before_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record; heir uuid;
begin
  for c in select id from public.communities where owner_id = old.id loop
    select m.user_id into heir from public.community_members m
     where m.community_id = c.id and m.user_id <> old.id
     order by (m.role = 'mod') desc, m.created_at asc limit 1;
    if heir is not null then
      update public.communities set owner_id = heir where id = c.id;
      update public.community_members set role = 'owner' where community_id = c.id and user_id = heir;
    end if;
  end loop;
  return old;
end $$;
drop trigger if exists on_auth_user_before_delete on auth.users;
create trigger on_auth_user_before_delete before delete on auth.users for each row execute function private.auth_user_before_delete();

drop trigger if exists communities_after_insert on public.communities;
create trigger communities_after_insert after insert on public.communities for each row execute function private.communities_after_insert();

-- ───────────────────────────── reports ──────────────────────────────
create or replace function private.reports_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  new.status := 'open'; new.created_at := now(); new.assigned_to := null; new.resolved_by := null; new.resolved_at := null; new.resolution := null;
  if new.reporter_id is distinct from (select auth.uid()) then raise exception 'reports are filed as yourself' using errcode = '42501'; end if;
  perform private.rate_limit('reports', private.recent_count('reports', new.reporter_id, interval '1 day'), private.setting_int('limits.reports_per_day', 30));
  if new.reason !~ '^(spam|harassment|hate|violence|self_harm|sexual|misinformation|impersonation|copyright|privacy|scam|other)$' then
    raise exception 'unknown report reason' using errcode = '22023';
  end if;
  if new.details is not null and char_length(new.details) > 2000 then raise exception 'details are limited to 2000 characters' using errcode = '22001'; end if;
  new.priority := case when new.reason in ('violence','self_harm','sexual') then 1 when new.reason in ('harassment','hate','impersonation','privacy') then 2 else 3 end;
  return new;
end $$;

create or replace function private.reports_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare tid uuid; n int;
begin
  if new.target_type in ('transmission','comment') then
    begin tid := new.target_id::uuid; exception when others then return null; end;
    update public.reports set target_owner_id = (select author_id from public.transmissions where id = tid) where id = new.id;
    select count(distinct reporter_id) into n from public.reports
     where target_type in ('transmission','comment') and target_id = new.target_id and status in ('open','reviewing');
    if n >= private.setting_int('moderation.auto_hide_reports', 3) then
      update public.transmissions set moderation_state = 'hidden', moderated_at = now(), moderation_reason = 'auto-hidden pending review'
       where id = tid and moderation_state = 'visible';
      insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, report_id)
      values (null, 'transmission', new.target_id, 'auto_hide', 'reached report threshold', new.id);
    end if;
  elsif new.target_type = 'profile' then
    begin update public.reports set target_owner_id = new.target_id::uuid where id = new.id; exception when others then null; end;
  end if;
  return null;
end $$;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports for each row execute function private.reports_before_insert();
drop trigger if exists reports_after_insert on public.reports;
create trigger reports_after_insert after insert on public.reports for each row execute function private.reports_after_insert();

-- Protect the audit log: append-only for everyone.
create or replace function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'the audit log is append-only' using errcode = '42501'; end $$;
drop trigger if exists admin_audit_immutable on public.admin_audit_log;
create trigger admin_audit_immutable before update or delete on public.admin_audit_log for each row execute function private.audit_immutable();

update public.app_settings set value = '3' where key = 'moderation.auto_hide_reports' and value = '5'::jsonb;
