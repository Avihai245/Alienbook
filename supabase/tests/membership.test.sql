-- Paid memberships (20261230130000): who may write, Stripe sync rules, the Verified mark, every quota, monthly credits.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/membership.test.sql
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
begin
  perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true); perform set_config('role', 'anon', true);
end $$;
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
create function pg_temp.u(n integer) returns uuid language sql immutable as $$ select ('5d000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.sync(_sub text, _tier text, _status text, _end interval default '30 days', _cus text default 'cus_ann') returns text language sql as $$
  select public.membership_sync(_cus, _sub, _tier, _status, now() + _end, null, 'month') $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated', 'mb' || n || '@x.test', 'x', now(), now(), now(), '{}',
       jsonb_build_object('handle', 'mb_' || n, 'display_name', 'Mb ' || n) from generate_series(1, 3) n;
update public.profiles set onboarding_complete = true where id in (pg_temp.u(1), pg_temp.u(2), pg_temp.u(3));
update public.app_settings set value = '"off"' where key = 'membership.sales';

-- ═══ 1. nobody can make themselves a member ═══
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.must_fail('browser cannot write memberships', $q$insert into public.memberships (user_id, tier, status, current_period_end) values (pg_temp.u(1), 'plus', 'active', now() + interval '1 day')$q$, 'permission denied');
select pg_temp.must_fail('browser cannot sync', $q$select public.membership_sync('cus_x','sub_x','plus','active',now(),null,'month')$q$, 'permission denied');
select pg_temp.must_fail('browser cannot read billing', $q$select public.membership_billing(pg_temp.u(1))$q$, 'permission denied');
select pg_temp.must_fail('browser cannot set a customer', $q$select public.membership_set_customer(pg_temp.u(1),'cus_x',true)$q$, 'permission denied');
select pg_temp.must_fail('browser cannot read plans directly', 'select * from private.membership_plans', 'permission denied');
select pg_temp.must_fail('browser cannot read billing rows', 'select * from private.membership_billing', 'permission denied');
select pg_temp.check('free account: no tier, free limits', public.my_membership() ->> 'tier' is null and (public.my_membership() ->> 'post_chars')::int = 2200);
select pg_temp.must_fail('free account: 2,201 characters refused', $q$select public.create_transmission(gen_random_uuid(), repeat('a', 2201))$q$, 'too long');

-- ═══ 2. catalog ═══
select pg_temp.as_anon();
select pg_temp.check('catalog: three plans, sales off', jsonb_array_length(public.membership_catalog() -> 'plans') = 3 and not (public.membership_catalog() ->> 'on_sale')::boolean);
select pg_temp.check('catalog: every quota grows with the plan', (
  select bool_and(v2 >= v1) from (select k, (public.membership_catalog() #>> array['plans', i::text, 'perks', k])::int v1, (public.membership_catalog() #>> array['plans', (i+1)::text, 'perks', k])::int v2
    from generate_series(0,1) i, unnest(array['ali_per_day','ali_images_per_day','post_chars','edit_hours','scheduled_posts','portraits_per_day','credits_per_month','reach_pct']) k) x));
select pg_temp.check('catalog: paid is always more than free', (
  select bool_and((public.membership_catalog() #>> array['plans','0','perks',k])::int > (public.membership_catalog() #>> array['free',k])::int)
    from unnest(array['ali_per_day','ali_images_per_day','post_chars','edit_hours','scheduled_posts','portraits_per_day','reach_pct']) k));
select pg_temp.must_fail('guest has no membership to read', 'select public.my_membership()', 'permission denied');
select pg_temp.as_owner();
update public.app_settings set value = '"test"' where key = 'membership.sales';
insert into public.user_roles (user_id, role) values (pg_temp.u(3), 'super_admin');
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('test sales: closed to members', not (public.membership_catalog() ->> 'on_sale')::boolean);
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.check('test sales: open to admins', (public.membership_catalog() ->> 'on_sale')::boolean);

-- the waitlist is told once, when sales open
insert into public.membership_waitlist (user_id, tier) values (pg_temp.u(3), 'plus'), (pg_temp.u(3), 'premium');
select pg_temp.as_owner();
update public.app_settings set value = '"open"' where key = 'membership.sales';
update public.app_settings set value = '"open"' where key = 'membership.sales';
select pg_temp.check('waitlist told once', (select count(*) = 1 from public.notifications where user_id = pg_temp.u(3) and payload ->> 'event' = 'membership_open'));
select pg_temp.check('nobody else is told', not exists (select 1 from public.notifications where user_id = pg_temp.u(1) and payload ->> 'event' = 'membership_open'));

-- ═══ 3. Stripe sync ═══
select pg_temp.as_owner();
select pg_temp.check('sync: unknown customer ignored', pg_temp.sync('sub_1', 'plus', 'active', _cus => 'cus_nobody') = 'ignored');
select public.membership_set_customer(pg_temp.u(1), 'cus_ann', true);
select pg_temp.check('sync: unpaid first subscription gives nothing', pg_temp.sync('sub_1', 'plus', 'incomplete') = 'ignored' and private.member_tier(pg_temp.u(1)) is null);
select pg_temp.must_fail('sync: unknown plan refused', $q$select pg_temp.sync('sub_1', 'gold', 'active')$q$, 'unknown plan');
select pg_temp.check('sync: paid: accepted', pg_temp.sync('sub_1', 'plus', 'active') = 'ok');
select pg_temp.check('sync: paid', private.member_tier(pg_temp.u(1)) = 'plus');
select pg_temp.check('sync: the same event twice', pg_temp.sync('sub_1', 'plus', 'active') = 'ok' and (select count(*) = 1 from public.memberships where user_id = pg_temp.u(1)));
select pg_temp.check('credits: one monthly grant', (select sum(delta) = 500 from public.credit_ledger where user_id = pg_temp.u(1) and reason = 'membership'));
select pg_temp.check('sync: second live subscription reported', pg_temp.sync('sub_2', 'premium', 'active') = 'duplicate' and private.member_tier(pg_temp.u(1)) = 'plus');
select pg_temp.check('sync: another subscription ending changes nothing', pg_temp.sync('sub_0', 'plus', 'canceled') = 'ignored' and private.member_tier(pg_temp.u(1)) = 'plus');
select pg_temp.check('mark: blue for Plus, in post authors too', private.pj(pg_temp.u(1)) ->> 'verified' = 'blue');
select pg_temp.check('mark: none for others', private.pj(pg_temp.u(2)) ->> 'verified' is null);

-- ═══ 4. quotas ═══
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('Plus: 4,000 characters', public.create_transmission('5d100000-0000-4000-8000-000000000001', repeat('a', 4000)) is not null);
select pg_temp.must_fail('Plus: 4,001 refused', $q$select public.create_transmission(gen_random_uuid(), repeat('a', 4001))$q$, 'too long');
select pg_temp.check('Plus: long scheduled post', public.schedule_transmission(repeat('b', 4000), null, null, null, null, null, now() + interval '1 hour') is not null);
select pg_temp.must_fail('Plus: longer scheduled post refused', $q$select public.schedule_transmission(repeat('b', 4001), null, null, null, null, null, now() + interval '1 hour')$q$, 'too long');
select pg_temp.check('my profile carries the membership', public.get_my_profile() #>> '{membership,tier}' = 'plus' and (public.get_my_profile() #>> '{membership,edit_hours}')::int = 72);
select pg_temp.check('my data export carries it', public.export_my_data() #>> '{membership,tier}' = 'plus');
select public.create_transmission('5d100000-0000-4000-8000-000000000002', 'edit me');
select pg_temp.as_owner();
update public.transmissions set created_at = now() - interval '48 hours' where id = '5d100000-0000-4000-8000-000000000002';
select pg_temp.as_user(pg_temp.u(1));
update public.transmissions set content = 'edited' where id = '5d100000-0000-4000-8000-000000000002';
select pg_temp.check('Plus: edits after 48 hours', (select content = 'edited' from public.transmissions where id = '5d100000-0000-4000-8000-000000000002'));
select pg_temp.as_owner();
update public.transmissions set created_at = now() - interval '73 hours' where id = '5d100000-0000-4000-8000-000000000002';
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.must_fail('Plus: not after 72 hours', $q$update public.transmissions set content = 'late' where id = '5d100000-0000-4000-8000-000000000002'$q$, 'edit window');
select pg_temp.as_owner();
select pg_temp.check('reach: +10%', (select round(reach::numeric, 2) = 1.10 from private.post_signals(array['5d100000-0000-4000-8000-000000000001'::uuid])));
update public.author_signals set reach_multiplier = 0.5 where author_id = pg_temp.u(1);
select pg_temp.check('reach: reduced by staff stays reduced', (select reach < 0.6 from private.post_signals(array['5d100000-0000-4000-8000-000000000001'::uuid])));

-- ═══ 5. upgrade, support priority, failed payment, end ═══
select pg_temp.check('upgrade: accepted', pg_temp.sync('sub_1', 'authority', 'active') = 'ok');
select pg_temp.check('upgrade', private.pj(pg_temp.u(1)) ->> 'verified' = 'gold');
select pg_temp.check('upgrade: no second grant this month', (select count(*) = 1 from public.credit_ledger where user_id = pg_temp.u(1) and reason = 'membership'));
select pg_temp.as_user(pg_temp.u(1)); select public.support_create_ticket('other', 'member question', 'a question from a member');
select pg_temp.as_user(pg_temp.u(2)); select public.support_create_ticket('other', 'free question', 'a question from a free account');
select pg_temp.as_owner();
select pg_temp.check('support: members first', (select priority from public.support_tickets where requester_id = pg_temp.u(1)) = 2 and (select priority from public.support_tickets where requester_id = pg_temp.u(2)) = 3);
select pg_temp.check('failed renewal keeps access while Stripe retries: accepted', pg_temp.sync('sub_1', 'authority', 'past_due') = 'ok');
select pg_temp.check('failed renewal keeps access while Stripe retries', private.member_tier(pg_temp.u(1)) = 'authority');
select pg_temp.check('ended: access, mark and limits go: accepted', pg_temp.sync('sub_1', 'authority', 'canceled') = 'ok');
select pg_temp.check('ended: access, mark and limits go', private.member_tier(pg_temp.u(1)) is null
  and private.pj(pg_temp.u(1)) ->> 'verified' is null and private.member_limit(pg_temp.u(1), 'post_chars', 2200) = 2200);
select pg_temp.check('posts written as a member stay', (select char_length(content) = 4000 from public.transmissions where id = '5d100000-0000-4000-8000-000000000001'));
select pg_temp.check('joining again with a new subscription: accepted', pg_temp.sync('sub_9', 'plus', 'active') = 'ok');
select pg_temp.check('joining again with a new subscription', private.member_tier(pg_temp.u(1)) = 'plus');
select pg_temp.check('no event for months: access ends by itself: accepted', pg_temp.sync('sub_9', 'plus', 'active', '-10 days') = 'ok');
select pg_temp.check('no event for months: access ends by itself', private.member_tier(pg_temp.u(1)) is null);
-- test mode, then live: the new customer starts clean
select public.membership_set_customer(pg_temp.u(2), 'cus_test', false);
select pg_temp.check('test customer', pg_temp.sync('sub_t', 'plus', 'active', _cus => 'cus_test') = 'ok');
select public.membership_set_customer(pg_temp.u(2), 'cus_live', true);
select pg_temp.check('the old customer no longer counts', pg_temp.sync('sub_t', 'plus', 'canceled', _cus => 'cus_test') = 'ignored' and (select subscription_id is null from private.membership_billing where user_id = pg_temp.u(2)));
select pg_temp.check('sync: account gone', (select public.membership_set_customer('5d000000-0000-4000-8000-0000000000ff', 'cus_gone', true)) is not null and pg_temp.sync('sub_g', 'plus', 'active', _cus => 'cus_gone') = 'orphan');

select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'membership tests failed'; end if; end $$;
rollback;
