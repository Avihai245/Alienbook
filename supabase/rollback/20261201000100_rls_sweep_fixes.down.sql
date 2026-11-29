-- Rollback of 20261201000100: restores the table-level SELECT grants, the default EXECUTE on the two private helpers and
-- the previous bodies of post_view_count / record_post_view (CREATE OR REPLACE keeps their EXECUTE grants).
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

CREATE OR REPLACE FUNCTION public.post_view_count(_tid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select count(*)::int from public.post_views where transmission_id = _tid;
$function$;

CREATE OR REPLACE FUNCTION public.record_post_view(_tid uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c integer; uid uuid := auth.uid();
begin
  if _tid is null then return 0; end if;
  if uid is not null and private.can_view_transmission(_tid, uid) and not exists (
       select 1 from public.post_views v where v.transmission_id = _tid and v.viewer_id = uid
          and v.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') then
    insert into public.post_views(transmission_id, viewer_id) values (_tid, uid);
  end if;
  select count(*) into c from public.post_views where transmission_id = _tid;
  return c;
end $function$;
