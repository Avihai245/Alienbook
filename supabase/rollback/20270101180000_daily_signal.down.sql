-- Undo 20270101180000_daily_signal.sql (deletes Daily Signal results and push choices).
do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from cron.job where jobname = 'alienbook-daily-reminder') then perform cron.unschedule('alienbook-daily-reminder'); end if; end $$;
drop trigger if exists notifications_push on public.notifications;
drop function if exists private.push_notification(), private.push_daily(), private.push_users(uuid[], text), public.push_targets_for(uuid[], text), public.push_peek(text),
  public.my_push_prefs(), public.set_push_prefs(boolean, boolean, int, text), public.save_signal(date, text), public.signal_today();
CREATE OR REPLACE FUNCTION public.my_learning()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) uid),
  days as (select distinct (created_at at time zone 'utc')::date d from public.learning_events, me where user_id = me.uid),
  run as (
    select d, d - (row_number() over (order by d))::int grp from days
  ),
  streaks as (select grp, max(d) last_day, count(*) len from run group by grp)
  select jsonb_build_object(
    'streak', coalesce((select len from streaks where last_day >= (now() at time zone 'utc')::date - 1 order by last_day desc limit 1), 0),
    'today', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid and created_at >= date_trunc('day', now())), 0),
    'total', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid), 0),
    'done', coalesce((select jsonb_agg(ref || '|' || kind) from (select ref, kind from public.learning_events, me where user_id = me.uid order by created_at desc limit 800) x), '[]'::jsonb)
  );
$function$;
CREATE OR REPLACE FUNCTION public.learning_public(_handle text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with u as (select id from public.profiles where lower(handle) = lower(btrim(_handle, '@ ')) limit 1),
  days as (select distinct (e.created_at at time zone 'utc')::date d from public.learning_events e, u where e.user_id = u.id),
  run as (select d, d - (row_number() over (order by d))::int grp from days),
  streaks as (select grp, max(d) last_day, count(*) len from run group by grp)
  select case when not exists (select 1 from u) then null else jsonb_build_object(
    'streak', coalesce((select len from streaks where last_day >= (now() at time zone 'utc')::date - 1 order by last_day desc limit 1), 0),
    'pieces', (select count(*) from public.learning_events e, u where e.user_id = u.id and e.kind = 'read'),
    'karma', (select coalesce(sum(points), 0) from public.learning_events e, u where e.user_id = u.id)) end;
$function$;
CREATE OR REPLACE FUNCTION public.push_targets(_conversation uuid, _sender uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare out text[];
begin
  -- one push per device every 20 seconds is enough: the notification on the phone is a single line that is replaced
  with hit as (
    update public.push_subscriptions s set last_push_at = now()
      from public.conversation_members cm
     where cm.conversation_id = _conversation and cm.user_id = s.user_id and cm.user_id <> _sender and cm.request_state <> 'declined' and not cm.muted
       and not private.is_blocked_pair(cm.user_id, _sender) and (s.last_push_at is null or s.last_push_at < now() - interval '20 seconds')
    returning s.endpoint)
  select array_agg(endpoint) into out from hit;
  return coalesce(out, '{}');
end $function$;
drop function if exists private.learning_streak(uuid);
alter table public.push_subscriptions drop column if exists pending, drop column if exists last_social_at;
drop table if exists public.daily_signals, public.push_preferences;
