-- Every World lives (migration 20261231200000): a life kept with the account, rooms of people who may see each other, and homes.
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

create temp table who as select n, ('00000000-0000-4000-8000-00000000d' || lpad(n::text, 3, '0'))::uuid id from generate_series(1, 11) n;
grant select on who to anon, authenticated;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'world_t' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'world_t' || n)::jsonb, now(), now() from who;
update public.profiles set onboarding_complete = true where id in (select id from who);
create function pg_temp.u(_n int) returns uuid language sql as $$ select id from who where n = _n $$;
grant execute on function pg_temp.u(int) to anon, authenticated;
insert into private.world_lots (id, world, building, x, z, door_x, door_z, roof, floors, price, name) values (900001, 'testville', 1, 0, 0, 1, 1, 9, 2, 1000, 'First at Second'), (900002, 'testville', 2, 0, 0, 1, 1, 9, 1, 900000, 'Third at Fourth');

-- who may call what
select pg_temp.as_anon();
select pg_temp.must_fail('anon has no life', 'select public.world_life()', 'permission|auth');
select pg_temp.must_fail('anon cannot enter', $$select public.world_enter('earth', 'grey')$$, 'permission|auth');
select pg_temp.check('anon sees homes for sale', jsonb_array_length(public.world_lots('testville')) = 2);
select pg_temp.must_fail('the tables are closed', 'select * from private.world_homes', 'permission');

-- a life
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('no game kept yet', public.world_life()->'save' = 'null'::jsonb);
select pg_temp.must_fail('a save must be a save', $$select public.world_keep('[]')$$, 'bad save');
select pg_temp.check('the first game is taken over', (public.world_keep('{"credits": 1500, "dust": 1600, "being": "grey"}')->>'credits')::int = 1500);
select pg_temp.check('credits cannot be made up', (public.world_keep('{"credits": 900000, "dust": 900000}')->>'credits')::int < 1700);

-- homes
select pg_temp.check('buys the highest free floor', (public.world_buy(900001)->>'floor')::int = 2);
select pg_temp.must_fail('one home in a building', 'select public.world_buy(900001)', 'already live');
select pg_temp.must_fail('not without the credits', 'select public.world_buy(900002)', 'more credits');
select pg_temp.check('credits went down', (public.world_life()->'save'->>'credits')::int < 700);
select pg_temp.check('the home is on the list', public.world_life()->'homes'->0->>'name' = 'First at Second');
select pg_temp.check('nothing to collect yet', (public.world_collect()->>'paid')::int = 0);
select pg_temp.as_owner();
update private.world_homes set collected_at = now() - interval '30 days' where lot = 900001;
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('three days of rent at most', (public.world_collect()->>'paid')::int = 120);
select pg_temp.as_user(pg_temp.u(2));
select public.world_keep('{"credits": 1000, "dust": 1000}');
select pg_temp.check('the next one lives below', (public.world_buy(900001)->>'floor')::int = 1);
select pg_temp.check('neighbours see each other', public.world_lot(900001)->'people'->0->>'handle' = 'world_t1', public.world_lot(900001)::text);
select pg_temp.as_user(pg_temp.u(3));
select public.world_keep('{"credits": 1000, "dust": 1000}');
select pg_temp.must_fail('a full building is full', 'select public.world_buy(900001)', 'taken');
select pg_temp.must_fail('nobody gives back a home of others', 'select public.world_give_back(900001)', 'not your home');
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('seven tenths come back', (public.world_give_back(900001)->>'paid')::int = 700);

-- rooms
create temp table t_room (n int, topic text, tag text, people jsonb); grant all on t_room to authenticated;
create function pg_temp.enter(_n int, _world text default 'earth') returns void language plpgsql as $$
declare j jsonb; begin perform pg_temp.as_user(pg_temp.u(_n)); j := public.world_enter(_world, 'grey'); delete from t_room where n = _n; insert into t_room values (_n, j->>'topic', j->>'tag', j->'people'); end $$;
select pg_temp.as_owner(); delete from private.world_here;
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(4), pg_temp.u(1));
select pg_temp.enter(1); select pg_temp.enter(2); select pg_temp.enter(4);
select pg_temp.check('two people share a room', (select count(distinct topic) from t_room where n in (1, 2)) = 1);
select pg_temp.check('they know each other''s names', (select people->0->>'handle' from t_room where n = 2) = 'world_t1');
select pg_temp.check('blocked people never share a room', (select topic from t_room where n = 4) <> (select topic from t_room where n = 1));
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('may join their own room', private.world_topic_member((select topic from t_room where n = 1)));
select pg_temp.check('and no other room', not private.world_topic_member((select topic from t_room where n = 4)));
select pg_temp.check('the first greeting counts', public.world_meet((select tag from t_room where n = 2)));
select pg_temp.check('the second does not', not public.world_meet((select tag from t_room where n = 2)));
select pg_temp.check('nobody meets through a wall', not public.world_meet((select tag from t_room where n = 4)));
select pg_temp.enter(n) from generate_series(5, 11) n;
select pg_temp.as_owner();
select pg_temp.check('eight people at most', (select max(c) from (select count(*) c from private.world_here group by world, room) x) <= 8);
select pg_temp.enter(2, 'moon');
select pg_temp.as_owner();
select pg_temp.check('one place at a time', (select count(*) from private.world_here where user_id = pg_temp.u(2)) = 1);
update public.profiles set account_status = 'banned' where id = pg_temp.u(3);
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.must_fail('a banned account stays out', $$select public.world_enter('earth', 'grey')$$, 'not active');
select pg_temp.as_owner();
delete from auth.users where id = pg_temp.u(1);
select pg_temp.check('a deleted account leaves nothing', not exists (select 1 from private.world_homes where user_id = pg_temp.u(1)) and not exists (select 1 from private.world_lives where user_id = pg_temp.u(1)));

-- ── summary ─────────────────────────────────────────────────────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'world lives tests failed'; end if; end $$;
rollback;
