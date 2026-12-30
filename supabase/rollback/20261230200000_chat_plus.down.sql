-- Rollback of 20261230200000_chat_plus.sql. Channels, channel posts, group lines and push subscriptions are deleted.
-- Encrypted groups that already exist stay in the tables; take the app back to the version before it as well.
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname = 'chat-purge-expired'; end if; end $$;
create or replace function pg_temp.patch(_fn regproc, _from text, _to text) returns void language plpgsql as $f$
declare d text := pg_get_functiondef(_fn);
begin
  if position(_from in d) = 0 then return; end if;
  execute replace(d, _from, _to);
end $f$;
select pg_temp.patch('public.get_unread_counts', $a$and cm.request_state <> 'declined') + private.channels_unread(),$a$, $b$and cm.request_state <> 'declined'),$b$);
select pg_temp.patch('public.admin_list_reports', $a$'community','message','channel','broadcast')$a$, $b$'community','message','channel')$b$);
select pg_temp.patch('private.admin_report_target', $a$  elsif _type = 'broadcast' then
    select jsonb_build_object('kind', 'broadcast', 'id', c.id, 'slug', c.slug, 'name', c.name, 'about', c.about, 'owner', private.admin_profile_mini(c.owner_id))
      into r from public.broadcast_channels c where c.id = u;
  elsif _type = 'message' then$a$, $b$  elsif _type = 'message' then$b$);
select pg_temp.patch('private.admin_report_subject', $a$    when 'broadcast' then (select c.owner_id from public.broadcast_channels c where c.id = private.try_uuid(_rep.target_id))
    when 'message' then$a$, $b$    when 'message' then$b$);
select pg_temp.patch('private.reports_before_insert', $a$  elsif new.target_type = 'broadcast' then
    if tid is null or not private.is_open_channel(tid) then
      raise exception 'report target not found' using errcode = '22023';
    end if;
  elsif new.target_type = 'community' then$a$, $b$  elsif new.target_type = 'community' then$b$);
select pg_temp.patch('public.start_conversation', $a$  if state = 'pending' then
    perform private.rate_limit('dm_requests', (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'dm_requests' and e.at > now() - interval '1 day'),
                               private.setting_int('limits.dm_requests_per_day', 40));
    insert into private.rate_events (user_id, kind) values (v, 'dm_requests');
  end if;
  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key)$a$, $b$  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key)$b$);
select pg_temp.patch('public.get_inbox', $a$_conversation is not null or c.type = 'group' or exists$a$, $b$_conversation is not null or exists$b$);
select pg_temp.patch('public.get_inbox', $a$'request_state', cm.request_state, 'role', cm.role,$a$, $b$'request_state', cm.request_state,$b$);
select pg_temp.patch('public.get_inbox', $a$'media_type', m.media_type, 'created_at', m.created_at, 'deleted_at', m.deleted_at)$a$, $b$'media_type', m.media_type, 'created_at', m.created_at)$b$);
select pg_temp.patch('public.get_inbox', $a$'last_message_at', c.last_message_at, 'message_ttl', c.message_ttl, 'muted', me.muted, 'my_role', me.role,$a$, $b$'last_message_at', c.last_message_at,$b$);
select pg_temp.patch('private.messages_after_insert', $a$where conversation_id = new.conversation_id and user_id <> new.sender_id and not muted and not private.is_blocked_pair(user_id, new.sender_id) loop$a$, $b$where conversation_id = new.conversation_id and user_id <> new.sender_id loop$b$);
select pg_temp.patch('private.messages_block_guard', $a$if (select auth.uid()) is null or (select c.type from public.conversations c where c.id = new.conversation_id) = 'group' then return new; end if;$a$, $b$if (select auth.uid()) is null then return new; end if;$b$);

drop trigger if exists messages_stamp_expiry on public.messages;
drop trigger if exists messages_push on public.messages;
drop trigger if exists profiles_join_official_channel on public.profiles;
drop trigger if exists profiles_hand_over_groups on public.profiles;
drop policy if exists "messages: member read" on public.messages;
create policy "messages: member read" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id, (select auth.uid())));
delete from public.reports where target_type = 'broadcast';
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type = any (array['transmission','profile','channel','comment','message','community']));
create or replace function public.respond_message_request(_conversation uuid, _accept boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  update public.conversation_members set request_state = case when _accept then 'accepted' else 'declined' end
   where conversation_id = _conversation and user_id = (select auth.uid()) and request_state = 'pending';
  return jsonb_build_object('accepted', _accept);
end $$;
drop table if exists public.broadcast_posts, public.broadcast_followers, public.broadcast_channels, public.conversation_events, public.push_subscriptions, private.push_keys cascade;
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace::regnamespace::text || '.' || p.proname = any (array[
    'private.messages_stamp_expiry', 'private.can_read_message', 'private.poke_conversation', 'private.conversation_event', 'private.group_role',
    'public.delete_message', 'public.set_message_timer', 'private.add_to_group', 'private.group_title', 'public.create_group',
    'public.add_group_members', 'public.remove_group_member', 'private.hand_over_groups', 'public.set_group_admin', 'public.rename_group',
    'public.conversation_log', 'public.chat_trust', 'private.broadcast_count', 'private.is_chat_staff', 'private.is_open_channel', 'private.channel_json',
    'public.my_channels', 'public.get_channel', 'public.discover_channels', 'public.channel_posts', 'public.create_channel',
    'public.follow_channel', 'public.channel_seen', 'public.mute_channel', 'public.post_to_channel', 'public.delete_channel_post',
    'public.close_channel', 'private.join_official_channel', 'private.channels_unread', 'public.push_public_key', 'public.save_push',
    'public.drop_push', 'public.push_keys_get', 'public.push_keys_init', 'public.push_targets', 'public.push_gone',
    'private.push_new_message', 'private.purge_expired_messages']) loop execute 'drop function if exists ' || f || ' cascade'; end loop;
end $$;
delete from public.messages where deleted_at is not null or (expires_at is not null and expires_at <= now());
drop index if exists public.idx_messages_expires;
alter table public.messages drop column if exists deleted_at, drop column if exists expires_at;
alter table public.conversations drop constraint if exists conversations_message_ttl_check, drop column if exists message_ttl;
alter table public.conversation_members drop column if exists muted;
grant update (title) on public.conversations to authenticated;
grant delete on public.conversation_members to authenticated;
create policy "members: self or creator delete" on public.conversation_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_conversation_creator(conversation_id, (select auth.uid())));
delete from public.app_settings where key in ('limits.group_members', 'limits.groups_per_day', 'limits.group_adds_per_day', 'limits.dm_requests_per_day', 'limits.channels_per_day', 'limits.channel_posts_per_hour');
