-- Rollback for 20261129000710_messaging.sql (E2EE direct messages, scheme "ab1").
-- Removes only what that migration added. Stored keys, messages and reactions are left untouched.
do $$
begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "dm broadcast: members receive" on realtime.messages;
    drop policy if exists "dm broadcast: members send" on realtime.messages;
  end if;
end $$;
drop function if exists private.dm_topic_member(text);

drop function if exists public.get_inbox(uuid);

drop trigger if exists reports_message_guard on public.reports;
drop function if exists private.reports_message_guard();

drop trigger if exists message_reactions_before_insert on public.message_reactions;
drop function if exists private.message_reactions_before_insert();

drop trigger if exists messages_validate_payload on public.messages;
drop function if exists private.messages_validate_payload();

drop trigger if exists user_keys_before_write on public.user_keys;
drop function if exists private.user_keys_before_write();
