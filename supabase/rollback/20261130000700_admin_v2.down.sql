-- Rollback of 20261130000700_admin_v2.sql. Restores the previous admin_session / appeal functions,
-- removes the v2 RPCs, the rollup tables (derived data only — recomputed by the forward migration),
-- the anomaly thresholds and the indexes. No user data is touched.
drop function if exists public.admin_attention();
drop function if exists public.admin_overview();
drop function if exists public.admin_growth(integer, text);
drop function if exists public.admin_health(integer);
drop function if exists public.admin_list_restrictions(text, uuid, integer, integer);
drop function if exists public.admin_list_staff();
drop function if exists public.admin_export_audit(text, text, text, timestamptz, timestamptz, integer);
drop function if exists public.admin_lookup(text);
drop function if exists private.attention(boolean);
drop function if exists private.metrics_ensure(boolean);
drop function if exists private.metrics_refresh_snapshots();
drop function if exists private.metrics_refresh_cohorts(date);
drop function if exists private.metrics_retained(date, text, integer);
drop function if exists private.metrics_refresh(date, date);
drop function if exists private.user_bucket(boolean, boolean);
drop function if exists private.setting_num(text, numeric);
drop table if exists private.metrics_snapshots;
drop table if exists private.metrics_daily;
drop index if exists private.rate_events_kind_at;
drop index if exists public.idx_reactions_created;
drop index if exists public.idx_reports_created;
drop index if exists public.idx_profiles_restricted;
-- The `anomaly.*` thresholds in app_settings are kept on purpose: staff may have tuned them, nothing
-- reads them without the functions above, and the forward migration seeds them with `on conflict do nothing`.

-- Previous bodies (as of 20261130000600), grants and comments are kept by create or replace.
CREATE OR REPLACE FUNCTION public.admin_session()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); roles text[] := private.staff_roles((select auth.uid()));
begin
  if v is null or cardinality(roles) = 0 then
    raise exception 'permission denied: this needs a staff role' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'user_id', v, 'handle', private.handle_of(v), 'roles', to_jsonb(roles),
    'aal', coalesce((select auth.jwt()) ->> 'aal', 'aal1'),
    'mfa_required', private.setting_bool('security.require_staff_mfa', true),
    'mfa_ok', private.mfa_ok(),
    'permissions', jsonb_build_object(
      'dashboard', true,
      'users', roles && array['super_admin','admin','moderator','support'],
      'emails', roles && array['super_admin','admin','support'],
      'notes', roles && array['super_admin','admin','moderator','support'],
      'content', roles && array['super_admin','admin','moderator','support'],
      'reports', roles && array['super_admin','admin','moderator','support'],
      'communities', roles && array['super_admin','admin','moderator','support'],
      'moderate', roles && array['super_admin','admin','moderator'],
      'suspend', roles && array['super_admin','admin','moderator'],
      'ban', roles && array['super_admin','admin'],
      'mark_test', roles && array['super_admin','admin'],
      'set_rank', roles && array['super_admin','admin'],
      'transfer_community', roles && array['super_admin','admin'],
      'automation', roles && array['super_admin','admin','analyst'],
      'settings', roles && array['super_admin','admin'],
      'security_settings', 'super_admin' = any(roles),
      'audit', roles && array['super_admin','admin'],
      'roles', 'super_admin' = any(roles),
      'delete_users', 'super_admin' = any(roles)));
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_decide_appeal(_id uuid, _decision text, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := private.admin_require(array['super_admin','admin','moderator']); a public.moderation_appeals; note text; aid uuid; tgt uuid;
begin
  if _decision is null or _decision not in ('upheld','overturned') then raise exception 'decision must be upheld or overturned' using errcode = '22023'; end if;
  note := private.admin_reason(_note, false);
  select * into a from public.moderation_appeals where id = _id for update;
  if a.id is null then raise exception 'appeal not found' using errcode = 'P0002'; end if;
  if a.status <> 'open' then raise exception 'this appeal was already decided' using errcode = '22023'; end if;
  tgt := private.try_uuid(a.target_id);
  if _decision = 'overturned' then
    if a.target_type = 'transmission' then
      aid := private.admin_apply_content(tgt, 'restore', coalesce(note, 'Appeal overturned'), null, false);
    elsif a.target_type = 'profile' then
      if (select account_status from public.profiles where id = tgt) = 'banned' then perform private.admin_require(array['super_admin','admin']); end if;
      aid := private.admin_apply_account(tgt, 'active', null, coalesce(note, 'Appeal overturned'), null, false);
    end if;
  end if;
  update public.moderation_appeals set status = _decision, decided_by = v, decided_at = now(), decision_note = note where id = _id;
  perform private.notify(a.user_id, null, 'system', 'appeal', a.id, jsonb_build_object('event', 'appeal_' || _decision, 'appeal_id', a.id,
    'text', case when _decision = 'overturned' then 'reviewed your appeal and reversed the decision.' else 'reviewed your appeal and kept the decision in place.' end
            || coalesce(' Note: ' || note, '')), 'appeal:' || a.id);
  perform private.admin_audit('appeal_' || _decision, 'appeal', _id::text, jsonb_build_object('note', note, 'target_type', a.target_type,
    'target_id', a.target_id, 'user', private.handle_of(a.user_id), 'moderation_action_id', aid));
  return jsonb_build_object('ok', true, 'status', _decision, 'moderation_action_id', aid);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_list_appeals(_status text DEFAULT 'open'::text, _offset integer DEFAULT 0, _limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := private.admin_require(array['super_admin','admin','moderator','support']); st text := coalesce(_status, 'open');
        lim integer := least(greatest(coalesce(_limit, 30), 1), 100); off integer := greatest(coalesce(_offset, 0), 0); items jsonb; n integer; counts jsonb;
begin
  if st not in ('open','upheld','overturned','all') then raise exception 'unknown status' using errcode = '22023'; end if;
  with page as (
    select a.* from public.moderation_appeals a where st = 'all' or a.status = st
     order by case when st = 'open' then a.created_at end asc, coalesce(a.decided_at, a.created_at) desc, a.id
     offset off limit lim
  )
  select jsonb_agg(jsonb_build_object('id', a.id, 'user', private.admin_profile_mini(a.user_id), 'target_type', a.target_type, 'target_id', a.target_id,
           'message', a.message, 'status', a.status, 'created_at', a.created_at, 'decided_at', a.decided_at, 'decision_note', a.decision_note,
           'decided_by', private.handle_of(a.decided_by), 'target', private.admin_report_target(a.target_type, a.target_id),
           'action', (select jsonb_build_object('action', m.action, 'reason', m.reason, 'created_at', m.created_at, 'actor', private.handle_of(m.actor_id))
                        from public.moderation_actions m where m.id = a.action_id))), count(*)
    into items, n from page a;
  select jsonb_build_object('open', count(*) filter (where status = 'open'), 'upheld', count(*) filter (where status = 'upheld'),
                            'overturned', count(*) filter (where status = 'overturned')) into counts from public.moderation_appeals;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'counts', counts, 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $function$
;

