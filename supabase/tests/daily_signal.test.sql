-- The Daily Signal, the forgiving streak, and phone notifications beyond chat.
begin;
create temp table t_results (name text, ok boolean);
grant all on t_results to authenticated, anon;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
select ('00000000-0000-4000-8000-00000000d00' || n)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sig' || n || '@test.local', jsonb_build_object('username', 'sigtest' || n), now(), now() from generate_series(1, 3) n;
create temp view d as select (now() at time zone 'utc')::date t;
grant select on d to authenticated, anon;
create function pg_temp.streak(variadic _ago int[]) returns int language plpgsql as $$
begin
  delete from public.learning_events where user_id = '00000000-0000-4000-8000-00000000d003';
  insert into public.learning_events (user_id, ref, kind, points, created_at) select '00000000-0000-4000-8000-00000000d003', 'practice:play-' || a, 'practice', 0, now() - make_interval(days => a) from unnest(_ago) a;
  return private.learning_streak('00000000-0000-4000-8000-00000000d003');
end $$;
insert into t_results values
  ('days in a row count', pg_temp.streak(0, 1, 2) = 3),
  ('not played yet today keeps the streak', pg_temp.streak(1, 2, 3) = 3),
  ('one missed day is forgiven', pg_temp.streak(0, 2, 3) = 3),
  ('yesterday missed: today can still save it', pg_temp.streak(2, 3) = 2),
  ('two missed days in a row end it', pg_temp.streak(3, 4, 5) = 0),
  ('two misses in one week start it again', pg_temp.streak(0, 2, 4, 5) = 1),
  ('a miss a week apart is forgiven again', pg_temp.streak(0, 2, 3, 4, 5, 6, 7, 8, 10, 11) = 10),
  ('nobody has a streak from nothing', pg_temp.streak(variadic '{}'::int[]) = 0);

insert into public.follows (follower_id, following_id) values ('00000000-0000-4000-8000-00000000d002', '00000000-0000-4000-8000-00000000d001') on conflict do nothing;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000d001","role":"authenticated"}', true);
create function pg_temp.refused(_d date, _r text) returns boolean language plpgsql as $$ begin perform public.save_signal(_d, _r); return false; exception when others then return true; end $$;
insert into t_results select 'yesterday''s Signal is closed', pg_temp.refused(t - 1, '11111') from d;
insert into t_results select 'giving up before three tries is not a result', pg_temp.refused(t, '10000') from d;
insert into t_results select 'nothing comes after a solved try', pg_temp.refused(t, '11111,11111') from d;
insert into t_results select 'nonsense is refused', pg_temp.refused(t, '11211') from d;
insert into t_results select 'a result earns 3 and starts the streak', (r->>'awarded')::int = 3 and (r->>'streak')::int = 1 and (r->>'new')::boolean from (select public.save_signal(t, '10001,11111') r from d) x;
insert into t_results select 'the first result stands', (r->>'awarded')::int = 0 and not (r->>'new')::boolean from (select public.save_signal(t, '11111') r from d) x;
insert into t_results select 'my result comes back', public.signal_today()->>'me' = '10001,11111';
insert into t_results select 'the one I do not follow is not listed', jsonb_array_length(public.signal_today()->'friends') = 0;
insert into t_results select 'push choices are kept', public.set_push_prefs(null, true, extract(hour from now() at time zone 'Asia/Jerusalem')::int, 'Asia/Jerusalem')->>'daily' = 'true';
select public.save_push('https://fcm.googleapis.com/fcm/send/test-endpoint-of-being-one-0001');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000d002","role":"authenticated"}', true);
insert into t_results select 'a follower sees the result', (x->0->>'tries')::int = 2 and (x->0->>'solved')::boolean and x->0->'being'->>'handle' is not null from (select public.signal_today()->'friends' x) y;
insert into t_results select 'nobody reads another''s row', (select count(*) = 0 from public.daily_signals);
reset role;

insert into t_results select 'no reminder once today''s is played', private.push_daily() = 0;
delete from public.daily_signals;
insert into t_results select 'the reminder goes out at the chosen hour', private.push_daily() = 1;
insert into t_results select 'and only once a day', private.push_daily() = 0;
update public.push_preferences set last_daily = null, unanswered = 5;
insert into t_results select 'five unanswered reminders and it stops', private.push_daily() = 0;

delete from net.http_request_queue;
insert into public.notifications (user_id, actor_id, type) values ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-00000000d002', 'new_follower');
insert into t_results select 'a new follower wakes the phone', (select count(*) = 1 from net.http_request_queue);
insert into public.notifications (user_id, actor_id, type) values ('00000000-0000-4000-8000-00000000d001', '00000000-0000-4000-8000-00000000d003', 'new_follower');
insert into t_results select 'a second one right after does not', (select count(*) = 1 from net.http_request_queue);
update public.push_subscriptions set last_social_at = null;
update public.push_preferences set social = false;
insert into public.notifications (user_id, type) values ('00000000-0000-4000-8000-00000000d001', 'reply');
insert into t_results select 'turned off means off', (select count(*) = 1 from net.http_request_queue);
insert into t_results select 'the function gets the devices', public.push_targets_for(array['00000000-0000-4000-8000-00000000d001']::uuid[], 'social') = array['https://fcm.googleapis.com/fcm/send/test-endpoint-of-being-one-0001'];
set local role anon;
insert into t_results select 'a device learns only the kind and a number', (select array_agg(k order by k) from jsonb_object_keys(p) k) = array['count', 'kind'] and p->>'kind' = 'social' and (p->>'count')::int > 0
  from (select public.push_peek('https://fcm.googleapis.com/fcm/send/test-endpoint-of-being-one-0001') p) x;
insert into t_results select 'an unknown device learns nothing', public.push_peek('https://fcm.googleapis.com/fcm/send/someone-elses-endpoint-guess') is null;
reset role;
insert into t_results select 'members cannot send pushes', not has_function_privilege('authenticated', 'public.push_targets_for(uuid[],text)', 'execute') and not has_table_privilege('authenticated', 'public.push_preferences', 'select');
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where ok is not true)) from t_results;
do $$ begin if exists (select 1 from t_results where ok is not true) then raise exception 'daily signal tests failed'; end if; end $$;
rollback;
