-- Regression tests for 20261201000300_moderation_privacy.sql (RLS-SWEEP-3): who moderated a post, and the staff
-- reason of a restore, are not readable by viewers; the staff console still shows both.
-- NON-PRODUCTION databases only. One transaction, rolled back.
begin;
set client_min_messages = warning;

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create function pg_temp.as_user(_uid uuid, _aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', _aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{}', true); end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures ────────────────────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('4a000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'mp_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'mp_' || h)::jsonb, now(), now()
  from (values (1, 'author'), (2, 'mod'), (3, 'viewer')) v(n, h);
update public.profiles set onboarding_complete = true, is_test = true where id::text like '4a000000-0000-4000-8000-%';
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), '4a000000-0000-4000-8000-000000000002', 'mp-test', 'totp', 'verified', now(), now());
insert into public.user_roles (user_id, role) values ('4a000000-0000-4000-8000-000000000002', 'moderator');
insert into private.staff_factor_approvals (factor_id, user_id)
select f.id, f.user_id from auth.mfa_factors f where f.user_id = '4a000000-0000-4000-8000-000000000002' on conflict do nothing;
insert into public.transmissions (id, author_id, content, visibility)
values ('4b000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001', 'moderation privacy test post', 'public');

-- ── hide through the staff console ──────────────────────────────────────
select pg_temp.as_user('4a000000-0000-4000-8000-000000000002', 'aal2');
select public.admin_moderate_content('4b000000-0000-4000-8000-000000000001', 'hide', 'spam link under review');
select pg_temp.as_owner();
select pg_temp.check('hide: the moderator id is not stored on the post',
  (select moderated_by is null from public.transmissions where id = '4b000000-0000-4000-8000-000000000001'));
select pg_temp.check('hide: the reason stays on the hidden post (the author needs it to appeal)',
  (select moderation_reason = 'spam link under review' from public.transmissions where id = '4b000000-0000-4000-8000-000000000001'));
select pg_temp.check('hide: who moderated is kept privately',
  (select moderated_by = '4a000000-0000-4000-8000-000000000002' from private.transmission_moderation where transmission_id = '4b000000-0000-4000-8000-000000000001'));
select pg_temp.as_user('4a000000-0000-4000-8000-000000000001');
select pg_temp.check('hide: the author sees the reason but not who moderated',
  (select moderation_reason is not null and moderated_by is null from public.transmissions where id = '4b000000-0000-4000-8000-000000000001'));

-- ── restore through the staff console ───────────────────────────────────
select pg_temp.as_user('4a000000-0000-4000-8000-000000000002', 'aal2');
select public.admin_moderate_content('4b000000-0000-4000-8000-000000000001', 'restore', 'internal note: false positive by rule 7');
select pg_temp.check('the console still shows who moderated and the restore reason',
  (select (j -> 'item' ->> 'moderated_by') = 'mp_mod' and (j -> 'item' ->> 'moderation_reason') = 'internal note: false positive by rule 7'
     from public.admin_get_content('4b000000-0000-4000-8000-000000000001') j),
  (select (public.admin_get_content('4b000000-0000-4000-8000-000000000001') -> 'item')::text));
select pg_temp.as_anon();
select pg_temp.check('anon: the restored post shows neither who moderated nor the staff reason',
  (select moderated_by is null and moderation_reason is null from public.transmissions where id = '4b000000-0000-4000-8000-000000000001'));
select pg_temp.as_user('4a000000-0000-4000-8000-000000000003');
select pg_temp.check('viewer: same through the table',
  (select moderated_by is null and moderation_reason is null from public.transmissions where id = '4b000000-0000-4000-8000-000000000001'));
select pg_temp.check('viewer: same through get_thread',
  (select coalesce(j -> 'post' ->> 'moderated_by', '') = '' and coalesce(j -> 'post' ->> 'moderation_reason', '') = ''
     from public.get_thread('4b000000-0000-4000-8000-000000000001') j));
select pg_temp.as_owner();
select pg_temp.check('no post in the database carries a moderator id', not exists (select 1 from public.transmissions where moderated_by is not null));
select pg_temp.check('no visible post carries a moderation reason',
  not exists (select 1 from public.transmissions where moderation_state = 'visible' and moderation_reason is not null));
select pg_temp.check('the private table is not reachable by API roles',
  not has_table_privilege('authenticated', 'private.transmission_moderation', 'select') and not has_table_privilege('anon', 'private.transmission_moderation', 'select'));
select pg_temp.check('history is complete: hide and restore are in moderation_actions',
  (select count(*) = 2 from public.moderation_actions where target_id = '4b000000-0000-4000-8000-000000000001'));

-- ── summary ─────────────────────────────────────────────────────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'moderation privacy tests failed'; end if; end $$;
rollback;
