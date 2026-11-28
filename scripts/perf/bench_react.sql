\set n random(1, :users)
\set k random(0, 1999)
begin;
-- target picked as the bench superuser (no RLS) so only the RPC is measured
select set_config('bench.target', (select t.id::text from public.transmissions t join public.perf_users u on u.id = t.author_id
   where t.parent_id is null and t.visibility = 'public' order by t.created_at desc offset :k limit 1), true);
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.toggle_reaction(current_setting('bench.target')::uuid, 'resonate');
commit;
