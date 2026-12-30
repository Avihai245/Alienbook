-- The Truth Census (20261230040000): answers are private, results are percentages only from 20 answers up.
-- NON-PRODUCTION databases only. One transaction, rolled back.
begin;
set client_min_messages = warning;

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to anon, authenticated;

create function pg_temp.as_user(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
create function pg_temp.must_fail(_name text, _sql text, _pattern text default '.') returns void language plpgsql as $$
declare msg text;
begin
  begin
    execute _sql;
    insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into t_results values (_name, msg ~* _pattern, msg);
  end;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
create function pg_temp.u(n integer) returns uuid language sql immutable as $$ select ('7c000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1..21 real members, 22 a demo Guide, 23 a test account, 24 suspended
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated', 'cen_' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'cen_' || n)::jsonb, now(), now()
  from generate_series(1, 24) n;
delete from public.census_answers;
update public.profiles set is_demo = true where id = pg_temp.u(22);
update public.profiles set is_test = true where id = pg_temp.u(23);
update public.profiles set account_status = 'suspended', suspended_until = now() + interval '1 day' where id = pg_temp.u(24);

select pg_temp.as_anon();
select pg_temp.check('guest: sees the questions, no totals', public.census_results() #>> '{questions,identity,open}' = 'false' and public.census_results() -> 'mine' = '{}');
select pg_temp.must_fail('guest: cannot answer', $$select public.census_answer('{"seen":"yes"}')$$, 'permission denied');
select pg_temp.must_fail('guest: cannot read answers', 'select * from public.census_answers', 'permission denied');

select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('answer is kept', public.census_answer('{"identity":"hybrid","seen":"yes"}') -> 'mine' = '{"seen":"yes","identity":"hybrid"}');
select pg_temp.check('answer can change', public.census_answer('{"identity":"human"}') #>> '{mine,identity}' = 'human' and (select count(*) from public.census_answers) = 2);
select pg_temp.must_fail('unknown choice', $$select public.census_answer('{"identity":"admin"}')$$, 'on the list');
select pg_temp.must_fail('unknown question', $$select public.census_answer('{"zzz":"yes"}')$$, 'on the list');
select pg_temp.must_fail('not text', $$select public.census_answer('{"seen":["yes"]}')$$, 'on the list');
select pg_temp.must_fail('empty', $$select public.census_answer('{}')$$, 'choose an answer');
select pg_temp.must_fail('null', $$select public.census_answer(null)$$, 'choose an answer');
select pg_temp.must_fail('no direct writes', format('insert into public.census_answers (user_id, question_id, choice) values (%L, ''seen'', ''no'')', pg_temp.u(1)), 'permission denied');
select pg_temp.check('export has the answers', jsonb_array_length(public.export_my_data() -> 'census_answers') = 2 and public.export_my_data() ? 'profile');

select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('other members see nothing of mine', (select count(*) from public.census_answers) = 0 and public.census_results() -> 'mine' = '{}');
select pg_temp.as_user(pg_temp.u(24));
select pg_temp.must_fail('suspended: cannot answer', $$select public.census_answer('{"seen":"yes"}')$$, 'right now');

select pg_temp.as_owner();
insert into public.census_answers (user_id, question_id, choice) select pg_temp.u(n), 'identity', case when n <= 10 then 'starseed' else 'human' end from generate_series(2, 19) n;
insert into public.census_answers (user_id, question_id, choice) values (pg_temp.u(22), 'identity', 'hybrid'), (pg_temp.u(23), 'identity', 'hybrid');
select pg_temp.as_anon();
select pg_temp.check('19 real answers plus a Guide and a test account stay closed, without a count', public.census_results() #>> '{questions,identity,open}' = 'false' and public.census_results() #> '{questions,identity,total}' = 'null');
select pg_temp.as_user(pg_temp.u(20));
select pg_temp.check('20 answers open the result', public.census_answer('{"identity":"human"}') #>> '{questions,identity,total}' = '20');
select pg_temp.check('percentages are right', public.census_results() #> '{questions,identity,percent}' = '{"human":55,"starseed":45,"hybrid":0,"something_else":0,"exploring":0}');
select public.census_forget();
select pg_temp.check('forget removes only mine', public.census_results() -> 'mine' = '{}' and public.census_results() #>> '{questions,identity,open}' = 'false');
select pg_temp.as_owner();
select pg_temp.check('others are untouched', (select count(*) from public.census_answers where question_id = 'identity') = 21);

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'truth census tests failed'; end if; end $$;
rollback;
