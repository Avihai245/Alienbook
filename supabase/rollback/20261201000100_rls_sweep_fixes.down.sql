-- Rollback of 20261201000100: restores the table-level SELECT grants and the default EXECUTE on the two private helpers.
-- No data is touched. Re-runnable.
revoke select on public.reports from anon, authenticated;
grant select on public.reports to anon, authenticated;
revoke select on public.moderation_appeals from anon, authenticated;
grant select on public.moderation_appeals to anon, authenticated;
revoke select on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
revoke select on public.announcements from anon, authenticated;
grant select on public.announcements to anon, authenticated;

grant execute on function private.notify(uuid, uuid, text, text, uuid, jsonb, text) to public;
grant execute on function private.touch_activity(uuid) to public;
