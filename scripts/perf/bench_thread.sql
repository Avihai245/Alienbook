\set n random(1, :users)
\set k random(0, 499)
begin;
select set_config('bench.target', (select t.id::text from public.transmissions t
   where t.parent_id is null and t.reply_count > 0 and t.visibility = 'public' order by t.created_at desc offset :k limit 1), true);
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.get_thread(current_setting('bench.target')::uuid);
commit;
