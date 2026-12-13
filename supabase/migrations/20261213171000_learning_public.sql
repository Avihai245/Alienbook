-- A being's public learning stats for their profile: current streak, pieces finished, learning karma. No titles.
create or replace function public.learning_public(_handle text) returns jsonb language sql stable security definer set search_path = '' as $$
  with u as (select id from public.profiles where lower(handle) = lower(btrim(_handle, '@ ')) limit 1),
  days as (select distinct (e.created_at at time zone 'utc')::date d from public.learning_events e, u where e.user_id = u.id),
  run as (select d, d - (row_number() over (order by d))::int grp from days),
  streaks as (select grp, max(d) last_day, count(*) len from run group by grp)
  select case when not exists (select 1 from u) then null else jsonb_build_object(
    'streak', coalesce((select len from streaks where last_day >= (now() at time zone 'utc')::date - 1 order by last_day desc limit 1), 0),
    'pieces', (select count(*) from public.learning_events e, u where e.user_id = u.id and e.kind = 'read'),
    'karma', (select coalesce(sum(points), 0) from public.learning_events e, u where e.user_id = u.id)) end;
$$;
grant execute on function public.learning_public(text) to anon, authenticated;
