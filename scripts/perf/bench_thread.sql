\set n random(1, :users)
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
select public.get_thread((select id from public.transmissions where reply_count > 0 and parent_id is null order by created_at desc offset (:n % 500) limit 1));
commit;
