-- Rollback for 20261129000720_communities_academy.sql (Communities and Academy).
-- Removes only what that migration added and restores community_manage() as defined in
-- 20261129000400_social_rpc_api.sql. lesson_progress rows are dropped with the table.
drop function if exists public.get_academy();
drop trigger if exists lesson_progress_before_insert on public.lesson_progress;
drop function if exists private.lesson_progress_before_insert();
drop table if exists public.lesson_progress;

drop function if exists public.community_mod_queue(uuid);
drop function if exists public.community_pinned(uuid);
drop function if exists public.community_members_page(uuid, integer, integer);
drop function if exists public.get_community(text);
drop function if exists public.list_communities(text, text, text, integer, integer);

drop trigger if exists community_rules_limit on public.community_rules;
drop trigger if exists community_flair_limit on public.community_flair;
drop function if exists private.community_rules_flair_limit();
alter table public.community_rules drop constraint if exists community_rules_length_check;
alter table public.community_flair drop constraint if exists community_flair_length_check;

drop trigger if exists community_join_requests_after_insert on public.community_join_requests;
drop function if exists private.community_join_requests_after_insert();
drop trigger if exists community_join_requests_before_insert on public.community_join_requests;
drop function if exists private.community_join_requests_before_insert();

grant update (role) on public.community_members to authenticated;

drop trigger if exists communities_validate on public.communities;
drop function if exists private.communities_validate();
drop function if exists private.own_post_media(text);
revoke insert (cover_preset), update (cover_preset) on public.communities from authenticated;
alter table public.communities drop constraint if exists communities_cover_preset_check;
alter table public.communities drop column if exists cover_preset;

-- community_manage() as in 20261129000400_social_rpc_api.sql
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
