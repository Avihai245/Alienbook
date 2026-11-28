-- Removes the integrity triggers and helper functions. Apply 300.down first (policies use helpers).
-- Note: transmissions.author_id stays nullable — tombstones of deleted accounts have no author.
begin;
drop trigger if exists transmissions_before_insert on public.transmissions;
drop trigger if exists transmissions_after_insert on public.transmissions;
drop trigger if exists transmissions_after_delete on public.transmissions;
drop trigger if exists transmissions_before_update on public.transmissions;
drop trigger if exists transmissions_after_update on public.transmissions;
drop trigger if exists reactions_before_insert on public.reactions;
drop trigger if exists reactions_after_insert on public.reactions;
drop trigger if exists follows_before_insert on public.follows;
drop trigger if exists follows_after_change on public.follows;
drop trigger if exists blocks_after_insert on public.blocks;
drop trigger if exists blocks_before_insert on public.blocks;
drop trigger if exists privacy_after_change on public.privacy_settings;
drop trigger if exists profiles_before_update on public.profiles;
drop trigger if exists profiles_before_delete on public.profiles;
drop trigger if exists messages_before_insert on public.messages;
drop trigger if exists messages_after_insert on public.messages;
drop trigger if exists community_members_before_insert on public.community_members;
drop trigger if exists community_members_before_change on public.community_members;
drop trigger if exists community_members_after_change on public.community_members;
drop trigger if exists communities_before_insert on public.communities;
drop trigger if exists communities_after_insert on public.communities;
drop trigger if exists communities_before_delete on public.communities;
drop trigger if exists reports_before_insert on public.reports;
drop trigger if exists reports_after_insert on public.reports;
drop trigger if exists admin_audit_immutable on public.admin_audit_log;
drop trigger if exists on_auth_user_before_delete on auth.users;
alter table public.transmissions drop constraint if exists transmissions_author_id_fkey;
alter table public.transmissions add constraint transmissions_author_id_fkey foreign key (author_id) references public.profiles(id) on delete cascade;
commit;
-- Helper functions in schema "private" are left in place (harmless, not exposed through the API).
