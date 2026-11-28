\set n random(1, :users)
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.get_profile('perf_' || (1 + (:n * 31) % :users)); select public.get_feed('profile_posts', 30, null, null, 0, null, 'perf_' || (1 + (:n * 31) % :users));
commit;
