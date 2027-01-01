-- Every World on the profile (migration 20270101230000): who may see a life, what never leaves the server, and talk about evidence.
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

create temp table who as select n, ('00000000-0000-4000-8000-00000000e' || lpad(n::text, 3, '0'))::uuid id from generate_series(1, 5) n;
grant select on who to anon, authenticated;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'card_t' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'card_t' || n)::jsonb, now(), now() from who;
update public.profiles set onboarding_complete = true where id in (select id from who);
create function pg_temp.u(_n int) returns uuid language sql as $$ select id from who where n = _n $$;
grant execute on function pg_temp.u(int) to anon, authenticated;
insert into private.world_lots (id, world, building, x, z, door_x, door_z, roof, floors, price, name) values (900011, 'testville', 1, 0, 0, 1, 1, 9, 2, 1000, 'First at Second');

select pg_temp.as_user(pg_temp.u(1));
select public.world_keep('{"v": 4, "credits": 5000, "dust": 5000, "being": "mantis", "duty": 7, "at": {"w": "earth", "x": 1}, "pass": {"no": "GF-ABCD-2345", "day": "2027-01-01", "why": "truth"}}');
select public.world_buy(900011);
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('a member sees the being', public.world_card('card_t1')->'save'->>'being' = 'mantis');
select pg_temp.check('and the home', public.world_card('@CARD_T1')->'homes'->0->>'name' = 'First at Second');
select pg_temp.check('credits stay private', not (public.world_card('card_t1')->'save' ?| array['credits', 'dust', 'at', 'alone']));
select pg_temp.check('no life, no card', public.world_card('card_t2') is null);
select pg_temp.check('no such member', public.world_card('card_nobody') is null);
select pg_temp.as_anon();
select pg_temp.check('a guest sees a public profile', public.world_card('card_t1') is not null);

select pg_temp.as_owner();
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(1), pg_temp.u(3));
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.check('not across a block', public.world_card('card_t1') is null);
select pg_temp.as_owner();
update public.profiles set is_protected = true where id = pg_temp.u(1);
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('not a protected account', public.world_card('card_t1') is null);
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('you always see your own', public.world_card('card_t1') is not null);
select pg_temp.as_owner();
update public.profiles set is_protected = false where id = pg_temp.u(1);
update private.world_lives set save = save || '{"alone": true}' where user_id = pg_temp.u(1);
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('who plays alone is not shown', public.world_card('card_t1') is null);
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('and is told so', (public.world_card('card_t1')->>'hidden')::boolean);

select pg_temp.as_owner(); delete from private.world_here;
select pg_temp.as_user(pg_temp.u(1)); select public.world_enter('testville', 'mantis');
select pg_temp.as_user(pg_temp.u(2)); select public.world_enter('testville', 'grey');
select pg_temp.as_anon();
select pg_temp.check('counts who plays now', public.world_now() = '{"testville": 2}'::jsonb, public.world_now()::text);

select pg_temp.as_user(pg_temp.u(2));
select public.create_transmission(_id => '00000000-0000-4000-8000-0000000e9001'::uuid, _content => 'I think it was a balloon', _link_url => 'https://alienbook.io/atlas/t/roswell?every-world=field');
select pg_temp.check('a post about a piece is found', public.world_talk('https://alienbook.io/atlas/t/roswell?every-world=field')->'posts'->0->>'text' = 'I think it was a balloon', public.world_talk('https://alienbook.io/atlas/t/roswell?every-world=field')::text);
select pg_temp.check('another piece has its own talk', (public.world_talk('https://alienbook.io/atlas/t/roswell?every-world=twelve')->>'count')::int = 0);
select pg_temp.as_owner();
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(2), pg_temp.u(4));
select pg_temp.as_user(pg_temp.u(4));
select pg_temp.check('talk keeps blocks', (public.world_talk('https://alienbook.io/atlas/t/roswell?every-world=field')->>'count')::int = 0);
select pg_temp.as_owner();

-- ── summary ─────────────────────────────────────────────────────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'world card tests failed'; end if; end $$;
rollback;
