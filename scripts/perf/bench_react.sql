\set n random(1, :users)
\set k random(1, 2000)
begin;
select set_config('bench.target', (select id::text from public.perf_targets where k = :k), true);
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.toggle_reaction(current_setting('bench.target')::uuid, 'resonate');
commit;
