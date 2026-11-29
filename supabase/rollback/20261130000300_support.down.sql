-- Rollback for 20261130000300_support.sql
-- Removes the support desk API (requester + staff functions), its triggers, policies, helpers and
-- settings. The tables public.support_tickets, public.support_messages and public.support_macros are
-- KEPT with their rows (RLS on, no client privileges, so they are unreachable until the migration is
-- applied again). Re-applying the migration restores everything; settings come back with defaults.

drop function if exists public.admin_support_list(text, text, text, integer, text, boolean, integer, integer);
drop function if exists public.admin_support_get(uuid);
drop function if exists public.admin_support_staff();
drop function if exists public.admin_support_assign(uuid, uuid);
drop function if exists public.admin_support_reply(uuid, text, text);
drop function if exists public.admin_support_note(uuid, text);
drop function if exists public.admin_support_update(uuid, text, integer, text);
drop function if exists public.admin_support_stats(integer);
drop function if exists public.admin_support_macros();
drop function if exists public.admin_support_save_macro(uuid, text, text, text);
drop function if exists public.admin_support_delete_macro(uuid);

drop function if exists public.support_create_ticket(text, text, text, jsonb);
drop function if exists public.support_my_tickets(text, uuid, timestamptz, uuid, integer);
drop function if exists public.support_get_ticket(uuid);
drop function if exists public.support_reply(uuid, text);
drop function if exists public.support_close_ticket(uuid);
drop function if exists public.support_reopen_ticket(uuid, text);
drop function if exists public.support_rate_ticket(uuid, integer, text);

do $$ begin
  if to_regclass('public.support_tickets') is not null then
    drop trigger if exists support_tickets_before_insert on public.support_tickets;
    drop policy if exists "support_tickets: requester reads own" on public.support_tickets;
  end if;
  if to_regclass('public.support_messages') is not null then
    drop trigger if exists support_messages_before_insert on public.support_messages;
    drop policy if exists "support_messages: requester reads public thread" on public.support_messages;
  end if;
end $$;

drop function if exists private.support_tickets_before_insert();
drop function if exists private.support_messages_before_insert();
drop function if exists private.support_export(uuid);
drop function if exists private.support_notify_staff(uuid, public.support_tickets, text, text);
drop function if exists private.support_notify_requester(public.support_tickets, text, text, text);
drop function if exists private.support_context(jsonb, uuid);
drop function if exists private.support_related(jsonb);
drop function if exists private.support_requester_card(uuid);
drop function if exists private.support_message_json(public.support_messages, boolean);
drop function if exists private.support_message_json(public.support_messages, boolean, uuid);
drop function if exists private.support_ticket_json(public.support_tickets, boolean);
drop function if exists private.support_reopen_until(public.support_tickets);
drop function if exists private.support_post(uuid, uuid, text, text, boolean, text, jsonb);
drop function if exists private.support_staff_ticket(uuid);
drop function if exists private.support_scope(uuid);
drop function if exists private.support_is_agent(uuid);
drop function if exists private.support_access(public.support_tickets);
drop function if exists private.support_is_member(uuid);
drop function if exists private.support_clean(text, boolean);

drop index if exists public.idx_profiles_is_admin;

delete from public.app_settings
 where key in ('limits.support_tickets_per_day', 'limits.support_messages_per_hour', 'support.reopen_days', 'support.first_response_target_hours');

notify pgrst, 'reload schema';
