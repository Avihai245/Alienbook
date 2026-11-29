-- Rollback of 000820. Restores the previous functions/policies; keeps data (moderation_scope column and
-- the private tables are left in place, unused, so no rows are lost; drop them manually if wanted).
drop trigger if exists conversations_guard on public.conversations;
drop trigger if exists conversation_members_integrity on public.conversation_members;
drop trigger if exists messages_block_guard on public.messages;
drop trigger if exists user_roles_approve_factors on public.user_roles;
drop trigger if exists dating_likes_guard on public.dating_likes;
drop trigger if exists transmissions_moderation_scope on public.transmissions;
drop trigger if exists profiles_a_sanitize on public.profiles;
drop trigger if exists oracle_messages_guard on public.oracle_messages;
drop function if exists public.admin_approve_staff_factors(uuid);
grant select on public.link_previews to anon, authenticated;
drop policy if exists "dating_profiles: own read" on public.dating_profiles;
create policy "dating_profiles: own or visible match pool" on public.dating_profiles for select to authenticated
  using (user_id = (select auth.uid()) or private.dating_visible_to(user_id, (select auth.uid())));
drop policy if exists "Users clear poll votes" on public.poll_votes;
create policy "Users clear poll votes" on public.poll_votes as PERMISSIVE for DELETE to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
alter table public.oracle_messages drop constraint if exists oracle_messages_content_len;
create or replace function private.mfa_ok() returns boolean
language sql stable set search_path = '' as $$
  select not private.setting_bool('security.require_staff_mfa', true)
      or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2';
$$;

create or replace function private.admin_require(_roles text[]) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if private.is_staff(_roles) then return v; end if;
  if v is not null and private.has_role(v, _roles) then
    raise exception 'mfa_required: verify your second factor (aal2) to use staff tools' using errcode = '42501';
  end if;
  raise exception 'permission denied: this needs a staff role' using errcode = '42501';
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

create or replace function private.communities_before_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.visibility = 'private' then
    update public.transmissions set visibility = 'followers' where community_id = old.id and visibility = 'public' and parent_id is null;
  end if;
  return old;
end $$;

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

CREATE OR REPLACE FUNCTION public.ad_campaign_timeseries(_campaign uuid, _days integer DEFAULT 14)
 RETURNS TABLE(day date, impressions bigint, clicks bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = auth.uid() or public.is_admin(auth.uid()))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  with days as (
    select generate_series(
      (current_date - (greatest(_days, 1) - 1)),
      current_date,
      interval '1 day'
    )::date as day
  )
  select d.day,
    (select count(*) from public.ad_impressions i
       where i.campaign_id = _campaign and i.created_at::date = d.day),
    (select count(*) from public.ad_clicks k
       where k.campaign_id = _campaign and k.created_at::date = d.day)
  from days d
  order by d.day;
end;
$function$
;
drop function if exists private.conversations_guard();
drop function if exists private.conversation_members_integrity();
drop function if exists private.messages_block_guard();
drop function if exists private.user_roles_approve_factors();
drop function if exists private.staff_factors_ok(uuid);
drop function if exists private.is_established_reporter(uuid);
drop function if exists private.dating_compatible(uuid, uuid);
drop function if exists private.dating_likes_guard();
drop function if exists private.transmissions_moderation_scope();
drop function if exists private.profiles_sanitize();
drop function if exists private.oracle_messages_guard();
drop function if exists private.validate_post_urls(text[], text);
drop function if exists private.record_revision(uuid, text, text[]);
drop function if exists private.admin_audit_system(text, text, text, jsonb);
-- ASCII-only tag rule again; NOT VALID keeps any non-ASCII tags written while 000820 was live.
alter table public.transmission_hashtags drop constraint if exists transmission_hashtags_tag_check;
alter table public.transmission_hashtags add constraint transmission_hashtags_tag_check check (tag ~ '^[a-z0-9_]{1,50}$') not valid;
