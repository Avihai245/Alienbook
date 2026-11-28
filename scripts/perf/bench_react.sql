\set n random(1, :users)
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.toggle_reaction((select id from public.transmissions where parent_id is null and visibility = 'public' order by created_at desc offset (:n % 2000) limit 1), 'resonate');
commit;
