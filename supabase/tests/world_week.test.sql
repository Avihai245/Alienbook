-- The week in Every World (migration 20270102100000): what counts, the limit for one player, and who may see what.
-- NON-PRODUCTION databases only. One transaction, rolled back.
begin;
set client_min_messages = warning;
create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create function pg_temp.as_user(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true); end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{}', true); end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
create function pg_temp.must_fail(_name text, _sql text, _pattern text default '.') returns void language plpgsql as $$
declare msg text;
begin
  begin execute _sql; insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then get stacked diagnostics msg = message_text; insert into t_results values (_name, msg ~* _pattern, msg); end;
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

create temp table who as select n, ('00000000-0000-4000-8000-00000000f' || lpad(n::text, 3, '0'))::uuid id from generate_series(1, 5) n;
grant select on who to anon, authenticated;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'week_t' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'week_t' || n)::jsonb, now(), now() from who;
update public.profiles set onboarding_complete = true where id in (select id from who);
create function pg_temp.u(_n int) returns uuid language sql as $$ select id from who where n = _n $$;
grant execute on function pg_temp.u(int) to anon, authenticated;
delete from private.world_turf; delete from private.world_did;
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('what you did counts', (public.world_push('nordic', '{"strip": 10, "desert": 4}')->>'total')::int = 14);
select pg_temp.check('one push adds at most 40 to a place', (public.world_push('nordic', '{"strip": 9999}')->'hoods'->'strip'->>'points')::int = 50);
select public.world_push('nordic', '{"strip": 40}'); select public.world_push('nordic', '{"strip": 40}'); select public.world_push('nordic', '{"strip": 40}');
select pg_temp.check('one player counts for 150 a day', (public.world_week()->>'mine')::int = 150 and (public.world_week()->>'total')::int = 150);
select pg_temp.check('nothing below zero', (public.world_push('nordic', '{"strip": -50}')->>'total')::int = 150);
select pg_temp.must_fail('unknown places are refused', $$select public.world_push('nordic', '{"nowhere": 3}')$$, 'bad points');
select pg_temp.must_fail('words are refused', $$select public.world_push('nordic', '{"strip": "3"}')$$, 'bad points');
select pg_temp.must_fail('unknown beings are refused', $$select public.world_push('dragon', '{"strip": 3}')$$, 'bad points');
select pg_temp.must_fail('a list is refused', $$select public.world_push('nordic', '[1]')$$, 'bad points');
select pg_temp.must_fail('nobody reads the table', $$select * from private.world_did$$, 'permission denied');
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('another being can hold a place', public.world_push('mantis', '{"desert": 9}')->'hoods'->'desert' = '{"being": "mantis", "points": 9, "next": "nordic", "behind": 5}'::jsonb);
select pg_temp.as_anon();
select pg_temp.check('everybody can see the week', (public.world_week()->>'total')::int = 159 and (public.world_week()->>'mine')::int = 0);
select pg_temp.must_fail('guests do not count', $$select public.world_push('mantis', '{"strip": 1}')$$, 'permission denied');
select pg_temp.as_owner();
insert into private.world_turf values (private.world_monday() - 7, 'strip', 'grey', 499), (private.world_monday() - 14, 'strip', 'grey', 300), (private.world_monday() - 14, 'desert', 'lyran', 200);
select pg_temp.check('a floor needs 500', jsonb_array_length(public.world_week()->'floors') = 1 and (public.world_week()->'floors'->0->>'total')::int = 500);
select pg_temp.check('old weeks do not count now', (public.world_week()->>'total')::int = 159);

-- ── summary ─────────────────────────────────────────────────────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'world week tests failed'; end if; end $$;
rollback;
