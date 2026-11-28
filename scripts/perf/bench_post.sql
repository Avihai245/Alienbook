\set n random(1, :users)
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from public.perf_users where n = :n), 'role', 'authenticated')::text, true);
set local role authenticated;
insert into public.transmissions (author_id, content) values ((select id from public.perf_users where n = :n), 'bench post ' || :n);
commit;
