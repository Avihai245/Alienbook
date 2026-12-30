-- Waitlist (20261230100000): joining, places, friends, staff actions and the lock on new accounts.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/waitlist.test.sql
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
create function pg_temp.keep(_k text, _v jsonb) returns void language sql as $$
  insert into t_out values (_k, _v) on conflict (k) do update set v = excluded.v;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;


create function pg_temp.from_ip(_ip text) returns void language sql as $$ select set_config('request.headers', json_build_object('x-forwarded-for', _ip)::text, true); $$;
create function pg_temp.new_user(_n integer, _email text) returns text language sql as $$
  select format($q$insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', 'a1000000-0000-4000-8000-00000000000%s', 'authenticated', 'authenticated', %L, '', now(), '{"provider":"email"}', '{}', now(), now())$q$, _n, _email) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
do $do$ begin execute pg_temp.new_user(1, 'wl_boss@x.test'); execute pg_temp.new_user(2, 'wl_member@x.test'); end $do$;
insert into public.user_roles (user_id, role) values ('a1000000-0000-4000-8000-000000000001', 'admin');
update public.app_settings set value = 'false' where key in ('security.require_staff_mfa', 'registration.waitlist_only');
delete from private.waitlist; delete from private.waitlist_hits;

-- joining
select pg_temp.as_anon(); select pg_temp.from_ip('10.0.0.1');
select pg_temp.keep('a', public.waitlist_join('  Ann@X.test ', null, 'instagram'));
select pg_temp.from_ip('10.0.0.2');
select pg_temp.keep('b', public.waitlist_join('ben@x.test'));
select pg_temp.keep('c', public.waitlist_join('cy@x.test'));
select pg_temp.check('email is cleaned, nobody is let in on their own', (select v ->> 'email' = 'ann@x.test' and not (v ->> 'approved')::boolean and (v ->> 'place')::int = 1 from t_out where k = 'a'));
select pg_temp.check('third in line', (select (v ->> 'place')::int = 3 from t_out where k = 'c'));
select pg_temp.check('a known email reveals no status', public.waitlist_join('ann@x.test') = '{"already": true}'::jsonb);
select pg_temp.must_fail('not an email', $$select public.waitlist_join('ann at x')$$, 'valid email');
select pg_temp.must_fail('not an email: script', $$select public.waitlist_join('<b>@x.test')$$, 'valid email');
select pg_temp.must_fail('the list cannot be read', $$select * from private.waitlist$$, 'permission denied');
select pg_temp.check('an unknown token opens nothing', public.waitlist_status(gen_random_uuid()) is null);

-- friends
select public.waitlist_join('self' || n || '@x.test', (select v ->> 'code' from t_out where k = 'c')) from generate_series(1, 2) n;
select pg_temp.check('own connection does not count', (public.waitlist_status((select (v ->> 'token')::uuid from t_out where k = 'c')) ->> 'friends')::int = 0);
select pg_temp.from_ip('10.0.0.3');
select public.waitlist_join('friend' || n || '@x.test', upper((select v ->> 'code' from t_out where k = 'c'))) from generate_series(1, 5) n;
select pg_temp.keep('c2', public.waitlist_status((select (v ->> 'token')::uuid from t_out where k = 'c')));
select pg_temp.check('friends move you up, three at most per connection', (select (v ->> 'friends')::int = 3 and (v ->> 'place')::int = 1 from t_out where k = 'c2'), (select v::text from t_out where k = 'c2'));
select pg_temp.from_ip('10.0.0.4');
select public.waitlist_join('many' || n || '@x.test') from generate_series(1, 40) n;
select pg_temp.must_fail('forty an hour per connection', $$select public.waitlist_join('many41@x.test')$$, 'rate_limited');

-- staff
select pg_temp.must_fail('visitors cannot open the staff list', $$select public.admin_waitlist()$$, 'permission denied');
select pg_temp.as_user('a1000000-0000-4000-8000-000000000002');
select pg_temp.must_fail('members cannot open the staff list', $$select public.admin_waitlist()$$, 'permission denied');
select pg_temp.must_fail('members cannot let people in', $$select public.admin_waitlist_set(_next => 1)$$, 'permission denied');
select pg_temp.must_fail('members cannot export', $$select public.admin_waitlist_export()$$, 'permission denied');
select pg_temp.as_user('a1000000-0000-4000-8000-000000000001');
select pg_temp.keep('list', public.admin_waitlist());
select pg_temp.check('staff see the line in order', (select v #>> '{items,0,email}' = 'cy@x.test' and v #>> '{items,1,email}' = 'ann@x.test' and (v #>> '{counts,waiting}')::int = 50 and v #>> '{items,1,source}' = 'instagram' from t_out where k = 'list'));
select pg_temp.check('search', jsonb_array_length(public.admin_waitlist('friend') -> 'items') = 5);
select pg_temp.check('let the next two in', public.admin_waitlist_set(_next => 2) = 2 and (public.admin_waitlist(null, 'approved') #>> '{counts,approved}')::int = 2);
select pg_temp.must_fail('either people or a number', $$select public.admin_waitlist_set()$$, 'choose people');
select pg_temp.check('put one back', public.admin_waitlist_set(array[(select (x ->> 'id')::uuid from jsonb_array_elements(public.admin_waitlist(null, 'approved') -> 'items') x where x ->> 'email' = 'cy@x.test')], null, false) = 1);
select pg_temp.check('export is complete', jsonb_array_length(public.admin_waitlist_export()) = 50);
select pg_temp.as_owner();
select pg_temp.check('staff actions are logged', (select count(*) = 3 from public.admin_audit_log where actor_id = 'a1000000-0000-4000-8000-000000000001' and action in ('waitlist_let_in', 'waitlist_put_back', 'waitlist_export')));
select pg_temp.check('the person sees it', (public.waitlist_status((select (v ->> 'token')::uuid from t_out where k = 'a')) ->> 'approved')::boolean);

-- the lock
do $do$ begin execute pg_temp.new_user(3, 'open@x.test'); end $do$;
update public.app_settings set value = 'true' where key = 'registration.waitlist_only';
select pg_temp.must_fail('locked: a stranger cannot create an account', pg_temp.new_user(4, 'stranger@x.test'), 'waitlist');
select pg_temp.must_fail('locked: someone still waiting cannot', pg_temp.new_user(4, 'ben@x.test'), 'waitlist');
do $do$ begin execute pg_temp.new_user(5, 'Ann@x.test'); end $do$;
select pg_temp.check('locked: someone let in can', exists (select 1 from public.profiles where id = 'a1000000-0000-4000-8000-000000000005'));
select pg_temp.as_anon();
select pg_temp.check('the switch is readable by the site', (select value = 'true' from public.app_settings where key = 'registration.waitlist_only'));
select pg_temp.check('leaving works', public.waitlist_leave((select (v ->> 'token')::uuid from t_out where k = 'b')));
select pg_temp.check('leaving removes the entry', public.waitlist_status((select (v ->> 'token')::uuid from t_out where k = 'b')) is null);

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'waitlist tests failed'; end if; end $$;
rollback;
