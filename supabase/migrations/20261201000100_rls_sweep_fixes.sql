-- 20261201000100 — fixes from the generic RLS/grants sweep (scripts/qa/rls-sweep.cjs), phase A (backward compatible).
--   RLS-SWEEP-1  Staff identities / staff-internal fields on rows beings can read through PostgREST (completes the
--                phase-2 review's L-4, which removed them from export_my_data and ad_creatives only):
--                  reports              assigned_to, resolved_by, priority, resolution_note  (the reporter's own rows)
--                  moderation_appeals   decided_by                                          (the appellant's own rows)
--                  app_settings         updated_by                                          (public flags, everyone)
--                  announcements        created_by                                          (everyone)
--                The table-level SELECT grant becomes a column grant of every other column, so every query the app makes
--                keeps working (src/ selects explicit columns; staff read these through admin_* SECURITY DEFINER RPCs).
--                anon loses its dormant SELECT on reports/moderation_appeals (no policy ever let anon read them).
--   RLS-SWEEP-2  private.notify (forges a notification to anyone) and private.touch_activity are no longer executable
--                by API roles. Only SECURITY DEFINER code calls them; the private schema is not exposed by PostgREST,
--                so this is defence in depth.
-- Not changed here (see the sweep report): transmissions.moderated_by stays readable (RLS-SWEEP-3) — a column grant
-- would break SECURITY INVOKER RPCs that read whole transmissions rows (get_feed, get_thread…).
-- New columns added to these four tables later must be granted explicitly.
-- No rows are changed. Re-runnable. Rollback: supabase/rollback/20261201000100_rls_sweep_fixes.down.sql

-- ── RLS-SWEEP-1 ──
-- (REVOKE on the table also removes any column grants, so re-running starts from a clean slate.)
revoke select on public.reports from anon, authenticated;
grant select (id, reporter_id, target_type, target_id, reason, details, status, created_at, resolved_at, resolution, target_owner_id)
  on public.reports to authenticated;

revoke select on public.moderation_appeals from anon, authenticated;
grant select (id, user_id, action_id, target_type, target_id, message, status, decided_at, decision_note, created_at)
  on public.moderation_appeals to authenticated;

revoke select on public.app_settings from anon, authenticated;
grant select (key, value, is_public, description, updated_at) on public.app_settings to anon, authenticated;

revoke select on public.announcements from anon, authenticated;
grant select (id, title, body, is_active, created_at) on public.announcements to anon, authenticated;

-- ── RLS-SWEEP-2 ──
revoke execute on function private.notify(uuid, uuid, text, text, uuid, jsonb, text) from public, anon, authenticated;
revoke execute on function private.touch_activity(uuid) from public, anon, authenticated;
