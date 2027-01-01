-- Every World shop (migration 20261231300000): things, two kinds of credits, and orders that only Stripe's messages can pay.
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


create temp table who as select n, ('00000000-0000-4000-8000-00000000e' || lpad(n::text, 3, '0'))::uuid id from generate_series(1, 4) n;
grant select on who to anon, authenticated;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', 'shop_t' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'shop_t' || n, 'birth_year', case when n = 3 then extract(year from now())::int - 16 else 1990 end)::jsonb, now(), now() from who;
update public.profiles set onboarding_complete = true where id in (select id from who);
create function pg_temp.u(_n int) returns uuid language sql as $$ select id from who where n = _n $$;
create function pg_temp.sw(_key text, _v text) returns void language sql as $$ update public.app_settings set value = to_jsonb(_v) where key = _key $$;
grant execute on function pg_temp.u(int) to anon, authenticated;
insert into private.world_lots (id, world, building, x, z, door_x, door_z, roof, floors, price, name) values (900001, 'testville', 1, 0, 0, 1, 1, 9, 2, 8000, 'First at Second');
create temp table t_o (k text, o jsonb); grant all on t_o to anon, authenticated;

-- closed until the owner opens it
select pg_temp.check('starts switched off', (select count(*) from public.app_settings where key in ('world.shop', 'world.credit_sales') and value = '"off"') = 2);
select pg_temp.as_anon();
select pg_temp.check('anon reads the shop', public.world_shop()->>'open' = 'false' and public.world_shop()->'mine' = '[]'::jsonb);
select pg_temp.must_fail('anon cannot buy', $$select public.world_get('head_cap')$$, 'permission|auth');
select pg_temp.must_fail('the tables are closed', 'select * from private.world_wallets', 'permission');
select pg_temp.as_user(pg_temp.u(1));
select public.world_keep('{"credits": 5000, "dust": 5000}');
select pg_temp.must_fail('closed means closed', $$select public.world_get('head_cap')$$, 'closed');
select pg_temp.must_fail('nobody can order for themselves', format('select public.world_order(%L, %L, true)', pg_temp.u(1), 'bag'), 'permission');
select pg_temp.must_fail('nobody can say it is paid', $$select public.world_paid(gen_random_uuid(), 'pi_1', 499, 'usd', true)$$, 'permission');
select pg_temp.must_fail('nobody can call a refund', $$select public.world_refunded('pi_1', 499)$$, 'permission');
select pg_temp.as_owner();
select pg_temp.check('credits are not on sale', public.world_order(pg_temp.u(1), 'bag', true)->>'error' = 'not_on_sale');
select pg_temp.sw('world.shop', 'test'), pg_temp.sw('world.credit_sales', 'test');
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.must_fail('a test is for admins', $$select public.world_get('head_cap')$$, 'closed');

-- things
select pg_temp.as_owner(); select pg_temp.sw('world.shop', 'open');
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('buys with earned credits', public.world_get('head_cap') = '{"paid": 2000, "bought": 0}'::jsonb);
select pg_temp.check('they are gone', (public.world_life()->'save'->>'credits')::int = 3000);
select pg_temp.must_fail('not twice', $$select public.world_get('head_cap')$$, 'already');
select pg_temp.must_fail('not without credits', $$select public.world_get('head_crown')$$, 'more credits');
select pg_temp.must_fail('not what is not there', $$select public.world_get('free_money')$$, 'not for sale');
select pg_temp.check('wears it', public.world_wear('{"head": "head_cap", "suit": null, "paint": "#c8102e"}') = '{"head": "head_cap", "paint": "#c8102e"}'::jsonb);
select pg_temp.must_fail('not what is not theirs', $$select public.world_wear('{"head": "head_crown"}')$$, 'not yours');
select pg_temp.must_fail('not in the wrong place', $$select public.world_wear('{"suit": "head_cap"}')$$, 'not yours');
select pg_temp.must_fail('a colour is a colour', $$select public.world_wear('{"paint": "red;"}')$$, 'colour');
select pg_temp.must_fail('nothing else fits', $$select public.world_wear('{"admin": "true"}')$$, 'not yours');
select public.world_enter('testville', 'grey');
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('the others see it', public.world_enter('testville', 'grey')->'people'->0->'wear'->>'head' = 'head_cap');
select pg_temp.must_fail('the month is for members', 'select public.world_month()', 'members');

-- money
select pg_temp.as_owner(); select pg_temp.sw('world.credit_sales', 'open');
select pg_temp.check('a test key cannot sell to everybody', public.world_order(pg_temp.u(1), 'bag', false)->>'error' = 'unavailable');
select pg_temp.check('nobody under 18', public.world_order(pg_temp.u(3), 'bag', true)->>'error' = 'age');
select pg_temp.check('only packs there are', public.world_order(pg_temp.u(1), 'truck', true)->>'error' = 'pack');
insert into t_o select 'a', public.world_order(pg_temp.u(1), 'bag', true);
select pg_temp.check('the price is ours', (select (o->>'cents')::int = 499 and (o->>'credits')::int = 28000 from t_o where k = 'a'));
select pg_temp.check('an order alone gives nothing', not exists (select 1 from private.world_wallets where user_id = pg_temp.u(1) and bought > 0));
select pg_temp.check('another amount is refused', (select public.world_paid((o->>'id')::uuid, 'pi_a', 1, 'usd', true) from t_o where k = 'a') = 'mismatch');
select pg_temp.check('test money is refused', (select public.world_paid((o->>'id')::uuid, 'pi_a', 499, 'usd', false) from t_o where k = 'a') = 'mismatch');
select pg_temp.check('paid', (select public.world_paid((o->>'id')::uuid, 'pi_a', 499, 'USD', true) from t_o where k = 'a') = 'ok');
select pg_temp.check('paid once', (select public.world_paid((o->>'id')::uuid, 'pi_a', 499, 'usd', true) from t_o where k = 'a') = 'again');
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('the credits are there', (public.world_shop()->>'bought')::int = 28000);
select public.world_keep('{"credits": 10, "dust": 5000}');
select pg_temp.check('an old game cannot lose them', (public.world_shop()->>'bought')::int = 28000);
select pg_temp.check('earned credits go first', public.world_get('head_visor') = '{"paid": 10, "bought": 21010}'::jsonb);
select pg_temp.check('they buy a home', (public.world_buy(900001) - 'homes') = '{"floor": 2, "paid": 0, "bought": 13010}'::jsonb);
select pg_temp.as_owner();
select pg_temp.check('some money back takes some credits', public.world_refunded('pi_a', 100) = 'ok');
select pg_temp.check('as many as were paid for with it', (select bought = 13010 - 5611 from private.world_wallets where user_id = pg_temp.u(1)));
select pg_temp.check('the same refund twice does nothing', public.world_refunded('pi_a', 100) = 'again');
select pg_temp.check('never below zero', public.world_refunded('pi_a', 499) = 'ok');
select pg_temp.check('empty, not in debt', (select bought = 0 from private.world_wallets where user_id = pg_temp.u(1)));
select pg_temp.check('the books say so', (select status = 'refunded' and taken_back = 13010 from private.world_orders where payment_intent = 'pi_a'));
update public.app_settings set value = '500' where key = 'world.month_cap_cents';
insert into t_o select 'b', public.world_order(pg_temp.u(2), 'bag', true);
select public.world_paid((o->>'id')::uuid, 'pi_b', 499, 'usd', true) from t_o where k = 'b';
select pg_temp.check('there is a limit for 30 days', public.world_order(pg_temp.u(2), 'pocket', true)->>'error' = 'cap');
delete from auth.users where id = pg_temp.u(2);
select pg_temp.check('the books outlive the account, without the name', (select user_id is null from private.world_orders where payment_intent = 'pi_b') and not exists (select 1 from private.world_wallets where user_id = pg_temp.u(2)));

-- ── summary ─────────────────────────────────────────────────────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'world shop tests failed'; end if; end $$;
rollback;
