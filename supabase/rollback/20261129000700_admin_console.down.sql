-- Rollback for 20261129000700_admin_console.sql
-- Removes the admin console API, staff notes and helpers; restores the previous audit trigger and
-- table privileges. The audit log itself (public.admin_audit_log) is kept: it is append-only history.

drop function if exists public.admin_session();
drop function if exists public.admin_dashboard(date, date, text);
drop function if exists public.admin_list_users(text, text, boolean, timestamptz, uuid, integer);
drop function if exists public.admin_get_user(uuid);
drop function if exists public.admin_reveal_email(uuid);
drop function if exists public.admin_set_account_status(uuid, text, integer, text);
drop function if exists public.admin_set_test_account(uuid, boolean);
drop function if exists public.admin_update_profile(uuid, text, text, text);
drop function if exists public.admin_set_rank(uuid, integer, integer);
drop function if exists public.admin_set_role(uuid, text, boolean);
drop function if exists public.admin_delete_user(uuid, text);
drop function if exists public.admin_add_note(text, text, text);
drop function if exists public.admin_list_content(text, text, text, timestamptz, timestamptz, timestamptz, uuid, integer);
drop function if exists public.admin_get_content(uuid);
drop function if exists public.admin_moderate_content(uuid, text, text, uuid);
drop function if exists public.admin_list_reports(text, integer, text, text, integer, integer);
drop function if exists public.admin_get_report(uuid);
drop function if exists public.admin_assign_report(uuid, uuid);
drop function if exists public.admin_resolve_report(uuid, text, text, boolean, integer, boolean);
drop function if exists public.admin_dismiss_report(uuid, text, boolean);
drop function if exists public.admin_list_appeals(text, integer, integer);
drop function if exists public.admin_decide_appeal(uuid, text, text);
drop function if exists public.admin_list_communities(text, text, integer, integer);
drop function if exists public.admin_get_community(uuid);
drop function if exists public.admin_moderate_community(uuid, text, text);
drop function if exists public.admin_transfer_community(uuid, uuid, text);
drop function if exists public.admin_list_demo_profiles(text, integer, integer);
drop function if exists public.admin_automation_health(integer);
drop function if exists public.admin_list_settings();
drop function if exists public.admin_update_setting(text, jsonb);
drop function if exists public.admin_list_audit(text, text, text, text, timestamptz, timestamptz, bigint, integer);

drop function if exists private.admin_community_json(public.communities);
drop function if exists private.admin_report_json(public.reports);
drop function if exists private.admin_apply_content(uuid, text, text, uuid, boolean);
drop function if exists private.admin_apply_account(uuid, text, integer, text, uuid, boolean);
drop function if exists private.admin_content_json(public.transmissions);
drop function if exists private.admin_report_subject(public.reports);
drop function if exists private.admin_report_target(text, text);
drop function if exists private.admin_actions_for(text, text[], integer);
drop function if exists private.admin_note_list(text, text);
drop function if exists private.admin_profile_mini(uuid);
drop function if exists private.admin_reason(text, boolean);
drop function if exists private.user_type_match(boolean, boolean, text);
drop function if exists private.effective_status(text, timestamptz);
drop function if exists private.admin_audit(text, text, text, jsonb, text);
drop function if exists private.admin_require(text[]);
drop function if exists private.staff_roles(uuid);
drop function if exists private.like_escape(text);
drop function if exists private.try_uuid(text);

drop table if exists public.admin_notes;

drop index if exists public.idx_reports_owner_status;
drop index if exists public.idx_moderation_appeals_status;
drop index if exists public.idx_client_events_kind_created;
drop index if exists public.idx_follows_inserted;
drop index if exists public.idx_admin_audit_action;

-- Previous privileges (RLS still has no write policies on these tables).
grant insert, update, delete on public.user_roles to authenticated;
grant insert, update, delete on public.app_settings to authenticated;
grant insert, update, delete on public.moderation_actions to authenticated;
grant insert, update, delete on public.moderation_appeals to authenticated;

-- Previous audit trigger function (note: it blocks deleting accounts that appear as audit actors).
create or replace function private.audit_immutable() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'the audit log is append-only' using errcode = '42501'; end $$;
