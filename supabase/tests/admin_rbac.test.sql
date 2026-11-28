-- Admin console RBAC tests (migration 20261129000700). LOCAL stack only:
--   psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/admin_rbac.test.sql
-- Everything runs in one transaction that is rolled back. Roles are simulated the way PostgREST
-- does it: `set local role authenticated` + `set local request.jwt.claims = '{"sub":…,"aal":…}'`.
-- Fixtures: alice (regular), bob (granted moderator), dave (granted analyst), carol (super_admin).
\set QUIET on
\pset footer off
begin;

-- Self-contained fixtures: create the four test beings when the database doesn't have them
-- (fresh/staging databases). Rolled back with everything else.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', h || '@test.local', '', now(),
       '{"provider":"email"}', json_build_object('handle', h, 'display_name', initcap(h) || ' Test')::jsonb, now(), now()
  from unnest(array['alice','bob','carol','dave']) h
 where not exists (select 1 from auth.users u where u.email = h || '@test.local');
update public.profiles set onboarding_complete = true, is_test = true
 where id in (select id from auth.users where email like '%@test.local');
insert into public.user_roles (user_id, role) select id, 'super_admin' from auth.users where email = 'carol@test.local' on conflict do nothing;

create temp table _t (at timestamptz not null default clock_timestamp(), label text not null, ok boolean not null, detail text);
grant select, insert on _t to public;
create temp table _ids as select email, id from auth.users where email like '%@test.local';
grant select on _ids to public;

select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as alice2 from auth.users where email = 'alice@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as bob2 from auth.users where email = 'bob@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as dave2 from auth.users where email = 'dave@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as carol2 from auth.users where email = 'carol@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal1"}', id) as carol1 from auth.users where email = 'carol@test.local' \gset
select id as alice_id from auth.users where email = 'alice@test.local' \gset
select id as bob_id from auth.users where email = 'bob@test.local' \gset

-- ───────────── fixtures (as postgres) ─────────────
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
delete from public.user_roles where user_id in (select id from auth.users where email in ('alice@test.local','bob@test.local','dave@test.local'));
update public.profiles set is_admin = false where id in (select id from auth.users where email in ('alice@test.local','bob@test.local','dave@test.local'));
insert into public.user_roles (user_id, role) select id, 'moderator' from auth.users where email = 'bob@test.local';
insert into public.user_roles (user_id, role) select id, 'analyst' from auth.users where email = 'dave@test.local';
-- Staff authenticators: an aal2 session only counts with approved verified factors (000820, H-1).
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), u.id, 'rbac-test', 'totp', 'verified', now(), now() from auth.users u
 where u.email in ('alice@test.local', 'bob@test.local', 'carol@test.local', 'dave@test.local')
   and not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.friendly_name = 'rbac-test');
insert into private.staff_factor_approvals (factor_id, user_id)
select f.id, f.user_id from auth.mfa_factors f join auth.users u on u.id = f.user_id
 where u.email in ('alice@test.local', 'bob@test.local', 'carol@test.local', 'dave@test.local') and f.status = 'verified'
on conflict do nothing;
insert into public.transmissions (id, author_id, content)
  select 'aaaaaaaa-0000-4000-8000-00000000a001', id, 'admin rbac test fixture' from auth.users where email = 'alice@test.local';
insert into public.transmissions (id, author_id, content)
  select 'aaaaaaaa-0000-4000-8000-00000000a002', id, 'admin rbac report fixture' from auth.users where email = 'alice@test.local';
insert into public.reports (id, reporter_id, target_type, target_id, reason)
  select 'bbbbbbbb-0000-4000-8000-00000000b001', id, 'transmission', 'aaaaaaaa-0000-4000-8000-00000000a002', 'spam' from auth.users where email = 'dave@test.local';

-- ───────────── 0. every console RPC is SECURITY DEFINER with an empty search_path, none reads message content ─────────────
do $$
declare n int; bad text;
begin
  select count(*), string_agg(p.proname, ', ') filter (where not p.prosecdef or not ('search_path=""' = any(coalesce(p.proconfig, '{}')))
                                                       or p.prosrc ilike '%ciphertext%' or p.prosrc ilike '%media_nonce%')
    into n, bad from pg_proc p where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') like 'admin-console:%';
  if n < 31 then raise exception 'expected ≥31 admin RPCs, found %', n; end if;
  if bad is not null then raise exception 'not definer / search_path / touches messages: %', bad; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') like 'admin-console:%'
               and (has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute'))) then
    raise exception 'grants wrong: anon can execute or authenticated cannot';
  end if;
  insert into _t (label, ok) values (format('%s admin RPCs: SECURITY DEFINER, search_path='''', anon revoked, no message access', n), true);
exception when others then insert into _t (label, ok, detail) values ('admin RPC definitions and grants', false, sqlerrm);
end $$;

-- ───────────── 1. anon: no execute privilege on any console RPC ─────────────
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
declare f record; n int := 0;
begin
  for f in select p.proname, p.pronargs from pg_proc p where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') like 'admin-console:%' loop
    begin
      execute format('select public.%I(%s)', f.proname, array_to_string(array_fill('null'::text, array[f.pronargs]), ','));
      raise exception 'anon was allowed to call %', f.proname;
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  insert into _t (label, ok) values (format('anon: permission denied on all %s admin RPCs', n), true);
exception when others then insert into _t (label, ok, detail) values ('anon denied on every admin RPC', false, sqlerrm);
end $$;
reset role;

-- ───────────── 2. regular user (aal2): permission error on every console RPC ─────────────
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare f record; n int := 0;
begin
  for f in select p.proname, p.pronargs from pg_proc p where p.pronamespace = 'public'::regnamespace and obj_description(p.oid, 'pg_proc') like 'admin-console:%' loop
    begin
      execute format('select public.%I(%s)', f.proname, array_to_string(array_fill('null'::text, array[f.pronargs]), ','));
      raise exception 'a regular user was allowed to call %', f.proname;
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  -- …and cannot reach the tables behind them directly
  begin perform 1 from public.admin_audit_log limit 1; raise exception 'regular user read admin_audit_log';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.admin_notes limit 1; raise exception 'regular user read admin_notes';
  exception when insufficient_privilege then null; end;
  begin insert into public.user_roles (user_id, role) values ((select auth.uid()), 'super_admin'); raise exception 'regular user granted itself a role';
  exception when insufficient_privilege then null; end;
  begin update public.app_settings set value = 'false' where key = 'security.require_staff_mfa'; raise exception 'regular user changed a setting';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values (format('regular user: permission denied on all %s admin RPCs + staff tables', n), true);
exception when others then insert into _t (label, ok, detail) values ('regular user denied on every admin RPC', false, sqlerrm);
end $$;
reset role;

-- ───────────── 3. analyst: dashboard yes, PII no ─────────────
set local role authenticated;
set local request.jwt.claims = :'dave2';
do $$
declare d jsonb;
begin
  d := public.admin_dashboard(null, null, 'real');
  if d -> 'totals' is null or d -> 'activity' is null then raise exception 'dashboard payload incomplete'; end if;
  perform public.admin_automation_health(30);
  perform public.admin_list_demo_profiles(null, 0, 5);
  begin perform public.admin_reveal_email((select id from _ids where email = 'alice@test.local')); raise exception 'analyst saw an email';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_list_users('alice', 'all', false, null, null, 5); raise exception 'analyst listed users';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_list_users('test.local', 'all', true, null, null, 5); raise exception 'analyst searched by email';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_get_user((select id from _ids where email = 'alice@test.local')); raise exception 'analyst opened a user';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_list_content('all', null, null, null, null, null, null, 5); raise exception 'analyst listed content';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('analyst: reads dashboard/automation, denied emails, users and content', true);
exception when others then insert into _t (label, ok, detail) values ('analyst can read dashboard but not emails', false, sqlerrm);
end $$;
reset role;

-- ───────────── 4. moderator: hide yes; ban, roles, settings, emails no ─────────────
set local role authenticated;
set local request.jwt.claims = :'bob2';
do $$
declare r jsonb; alice uuid := (select id from _ids where email = 'alice@test.local');
begin
  r := public.admin_moderate_content('aaaaaaaa-0000-4000-8000-00000000a001', 'hide', 'rbac test: hide');
  if r ->> 'moderation_state' <> 'hidden' then raise exception 'content not hidden: %', r; end if;
  begin perform public.admin_moderate_content('aaaaaaaa-0000-4000-8000-00000000a001', 'remove', null); raise exception 'remove without reason accepted';
  exception when invalid_parameter_value then null; end;
  begin perform public.admin_set_account_status(alice, 'banned', null, 'rbac test ban'); raise exception 'moderator banned a user';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_role(alice, 'moderator', true); raise exception 'moderator granted a role';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_update_setting('registration.open', 'false'::jsonb); raise exception 'moderator changed a setting';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_reveal_email(alice); raise exception 'moderator saw an email';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_delete_user(alice, 'alice'); raise exception 'moderator deleted a user';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_list_audit(); raise exception 'moderator read the audit log';
  exception when insufficient_privilege then null; end;
  -- suspending is allowed for moderators and also blocks the auth login
  perform public.admin_set_account_status(alice, 'suspended', 3, 'rbac test suspension');
  -- resolving a report applies the action atomically and notifies the reporter
  r := public.admin_resolve_report('bbbbbbbb-0000-4000-8000-00000000b001', 'content_removed', 'rbac test resolve', true, null, true);
  if (r ->> 'reports_closed')::int < 1 then raise exception 'report not closed: %', r; end if;
  insert into _t (label, ok) values ('moderator: hides content, suspends, resolves reports; denied ban, roles, settings, email, delete, audit', true);
exception when others then insert into _t (label, ok, detail) values ('moderator can hide content but cannot ban or change roles', false, sqlerrm);
end $$;
reset role;

-- side effects of step 4, checked as postgres
do $$
declare alice uuid := (select id from _ids where email = 'alice@test.local'); bob uuid := (select id from _ids where email = 'bob@test.local');
begin
  if not exists (select 1 from public.admin_audit_log where action = 'content_hide' and actor_id = bob
                   and target_id = 'aaaaaaaa-0000-4000-8000-00000000a001' and 'moderator' = any(actor_roles) and details ->> 'aal' = 'aal2') then
    raise exception 'no audit row for content_hide';
  end if;
  if not exists (select 1 from public.moderation_actions where target_id = 'aaaaaaaa-0000-4000-8000-00000000a001' and action = 'hide' and actor_id = bob) then
    raise exception 'no moderation_actions row';
  end if;
  if not exists (select 1 from public.notifications where user_id = alice and type = 'system' and entity_id = 'aaaaaaaa-0000-4000-8000-00000000a001') then
    raise exception 'author was not notified';
  end if;
  if (select account_status from public.profiles where id = alice) <> 'suspended'
     or (select banned_until from auth.users where id = alice) is null then
    raise exception 'suspension not applied to profile + auth.users';
  end if;
  if (select moderation_state from public.transmissions where id = 'aaaaaaaa-0000-4000-8000-00000000a002') <> 'removed'
     or (select status from public.reports where id = 'bbbbbbbb-0000-4000-8000-00000000b001') <> 'resolved' then
    raise exception 'report resolution did not remove the content / close the report';
  end if;
  if not exists (select 1 from public.notifications n join auth.users u on u.id = n.user_id
                  where u.email = 'dave@test.local' and n.type = 'system' and n.payload ->> 'event' = 'report_reviewed') then
    raise exception 'reporter was not told the report was reviewed';
  end if;
  if not exists (select 1 from public.admin_audit_log where action = 'report_resolve' and actor_id = bob) then raise exception 'no audit row for report_resolve'; end if;
  insert into _t (label, ok) values ('audit + moderation_actions rows written, author and reporter notified, auth ban set', true);
exception when others then insert into _t (label, ok, detail) values ('the audit log row is written', false, sqlerrm);
end $$;

-- ───────────── 5. support: email (audited) yes, destructive no ─────────────
insert into public.user_roles (user_id, role) select id, 'support' from auth.users where email = 'alice@test.local';
update public.profiles set account_status = 'active', suspended_until = null where id = :'alice_id';
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare bob uuid := (select id from _ids where email = 'bob@test.local'); e jsonb;
begin
  e := public.admin_reveal_email(bob);
  if e ->> 'email' <> 'bob@test.local' then raise exception 'wrong email'; end if;
  perform public.admin_add_note('profile', bob::text, 'support note from the rbac test');
  begin perform public.admin_moderate_content('aaaaaaaa-0000-4000-8000-00000000a001', 'restore', null); raise exception 'support restored content';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_account_status(bob, 'suspended', 1, 'support should not'); raise exception 'support suspended a user';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('support: reveals email + adds notes; denied moderation and suspension', true);
exception when others then insert into _t (label, ok, detail) values ('support permissions', false, sqlerrm);
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.admin_audit_log a join auth.users u on u.id = a.actor_id
                  where u.email = 'alice@test.local' and a.action = 'user_view_email' and 'support' = any(a.actor_roles)) then
    raise exception 'email reveal was not audited';
  end if;
  insert into _t (label, ok) values ('sensitive read (email) is audited', true);
exception when others then insert into _t (label, ok, detail) values ('sensitive read (email) is audited', false, sqlerrm);
end $$;
delete from public.user_roles where role = 'support' and user_id = :'alice_id';

-- ───────────── 6. MFA: aal1 staff is denied while security.require_staff_mfa = true ─────────────
set local role authenticated;
set local request.jwt.claims = :'carol1';
do $$
declare s jsonb;
begin
  s := public.admin_session();                         -- the gate itself answers so the UI can start the MFA flow
  if (s ->> 'mfa_ok')::boolean or not (s ->> 'mfa_required')::boolean then raise exception 'session should report mfa required: %', s; end if;
  begin perform public.admin_dashboard(null, null, 'real'); raise exception 'aal1 super_admin read the dashboard';
  exception when insufficient_privilege then
    if sqlerrm not like 'mfa_required%' then raise exception 'unexpected error: %', sqlerrm; end if;
  end;
  begin perform public.admin_set_role((select id from _ids where email = 'bob@test.local'), 'admin', true); raise exception 'aal1 super_admin granted a role';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('aal1 staff denied (mfa_required) when MFA is required; admin_session reports it', true);
exception when others then insert into _t (label, ok, detail) values ('aal1 staff is denied when MFA is required', false, sqlerrm);
end $$;
reset role;
update public.app_settings set value = 'false' where key = 'security.require_staff_mfa';
set local role authenticated;
set local request.jwt.claims = :'carol1';
do $$ begin
  perform public.admin_dashboard(null, null, 'real');
  insert into _t (label, ok) values ('aal1 staff allowed once security.require_staff_mfa = false', true);
exception when others then insert into _t (label, ok, detail) values ('aal1 staff allowed when MFA is not required', false, sqlerrm);
end $$;
reset role;
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';

-- ───────────── 7. super_admin: role rules, hard delete guard rails ─────────────
set local role authenticated;
set local request.jwt.claims = :'carol2';
do $$
declare carol uuid := (select auth.uid()); bob uuid := (select id from _ids where email = 'bob@test.local');
begin
  begin perform public.admin_set_role(carol, 'super_admin', false); raise exception 'the last super_admin was removed';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_delete_user(bob, 'bob'); raise exception 'deleted a staff account';
  exception when insufficient_privilege then null; end;
  perform public.admin_set_role(bob, 'moderator', false);
  begin perform public.admin_delete_user(bob, 'not-bob'); raise exception 'deleted without the typed handle';
  exception when invalid_parameter_value then null; end;
  -- bob wrote audit rows as a moderator above: deleting him must keep them (actor_id → null)
  perform public.admin_delete_user(bob, '@bob');
  insert into _t (label, ok) values ('super_admin: last super_admin protected, staff/typo deletes refused, hard delete works', true);
exception when others then insert into _t (label, ok, detail) values ('super_admin role + delete rules', false, sqlerrm);
end $$;
reset role;
do $$ begin
  if exists (select 1 from auth.users where email = 'bob@test.local') or exists (select 1 from public.profiles where handle = 'bob') then
    raise exception 'bob still exists after hard delete';
  end if;
  if not exists (select 1 from public.admin_audit_log where actor_id is null and details ->> 'actor_handle' = 'bob' and action = 'content_hide') then
    raise exception 'audit rows of the deleted moderator were lost';
  end if;
  if not exists (select 1 from public.admin_audit_log where action = 'user_hard_delete' and details ->> 'handle' = 'bob') then
    raise exception 'hard delete not audited';
  end if;
  insert into _t (label, ok) values ('deleting an audit actor keeps the audit rows (actor_id set null, handle kept)', true);
exception when others then insert into _t (label, ok, detail) values ('audit rows survive actor deletion', false, sqlerrm);
end $$;

-- ───────────── 8. the audit log cannot be updated or deleted ─────────────
do $$ begin
  begin update public.admin_audit_log set action = 'tampered' where id = (select max(id) from public.admin_audit_log); raise exception 'audit row updated';
  exception when insufficient_privilege then null; end;
  begin update public.admin_audit_log set actor_id = null where actor_id is not null; raise exception 'audit actor nulled directly';
  exception when insufficient_privilege then null; end;
  begin delete from public.admin_audit_log where id = (select max(id) from public.admin_audit_log); raise exception 'audit row deleted';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('audit log: UPDATE and DELETE rejected even for the table owner', true);
exception when others then insert into _t (label, ok, detail) values ('audit log cannot be updated/deleted', false, sqlerrm);
end $$;
set local role authenticated;
set local request.jwt.claims = :'carol2';
do $$ begin
  begin update public.admin_audit_log set action = 'tampered'; raise exception 'staff updated the audit log';
  exception when insufficient_privilege then null; end;
  begin delete from public.admin_audit_log; raise exception 'staff deleted the audit log';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('audit log: super_admin session cannot UPDATE/DELETE either', true);
exception when others then insert into _t (label, ok, detail) values ('audit log immutable for staff', false, sqlerrm);
end $$;
reset role;

-- ───────────── 9. H-1: an authenticator added after the role grant is not trusted until approved ─────────────
reset role;
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select 'cccccccc-0000-4000-8000-00000000c001', id, 'rbac-late-factor', 'totp', 'verified', now(), now() from auth.users where email = 'dave@test.local';
set local role authenticated;
set local request.jwt.claims = :'dave2';
do $$ begin
  begin perform public.admin_automation_health(30); raise exception 'unapproved authenticator accepted';
  exception when insufficient_privilege then
    if sqlerrm not like 'mfa_required%approval%' then raise; end if;
  end;
  insert into _t (label, ok) values ('H-1: aal2 with an authenticator enrolled after the grant is denied until approved', true);
exception when others then insert into _t (label, ok, detail) values ('H-1: unapproved staff authenticator denied', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'carol2';
do $$ begin
  perform public.admin_approve_staff_factors((select id from _ids where email = 'dave@test.local'));
  begin perform public.admin_approve_staff_factors((select id from _ids where email = 'carol@test.local')); raise exception 'self-approval accepted';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('H-1: super_admin approves another staff member''s authenticators; self-approval refused', true);
exception when others then insert into _t (label, ok, detail) values ('H-1: authenticator approval', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'dave2';
do $$ begin
  perform public.admin_automation_health(30);
  insert into _t (label, ok) values ('H-1: approved authenticator restores staff access', true);
exception when others then insert into _t (label, ok, detail) values ('H-1: approved authenticator restores access', false, sqlerrm);
end $$;
reset role;

-- ───────────── summary ─────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || label || coalesce('  -> ' || detail, '') from _t order by at;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from _t;
\pset tuples_only off
do $$ begin
  if exists (select 1 from _t where not ok) then raise exception 'admin RBAC tests failed'; end if;
end $$;
rollback;
