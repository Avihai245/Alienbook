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
--   RLS-SWEEP-4  post_view_count(_tid) / record_post_view(_tid) returned the view count of ANY post id, including
--                followers-only, protected and private-community posts the caller cannot see (an existence + audience-
--                size oracle). They now answer 0 unless the caller can see the post; visible posts behave exactly as
--                before (guests are still not counted). Both move from search_path=public to ''.
-- Not changed here: transmissions.moderated_by (RLS-SWEEP-3) — a column grant would break SECURITY INVOKER RPCs that
-- read whole transmissions rows (get_feed, get_thread…); fixed instead by 20261201000300_moderation_privacy.sql.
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

-- ── RLS-SWEEP-4 ──
create or replace function public.post_view_count(_tid uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.can_view_transmission(_tid, (select auth.uid()))
              then (select count(*)::int from public.post_views v where v.transmission_id = _tid) else 0 end;
$$;

-- record_post_view: count each signed-in being once per post per UTC day; guests are not counted; invisible posts answer 0.
create or replace function public.record_post_view(_tid uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare c integer; uid uuid := (select auth.uid());
begin
  if _tid is null or not private.can_view_transmission(_tid, uid) then return 0; end if;
  if uid is not null and not exists (
       select 1 from public.post_views v where v.transmission_id = _tid and v.viewer_id = uid
          and v.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') then
    insert into public.post_views (transmission_id, viewer_id) values (_tid, uid);
  end if;
  select count(*) into c from public.post_views v where v.transmission_id = _tid;
  return c;
end $$;
