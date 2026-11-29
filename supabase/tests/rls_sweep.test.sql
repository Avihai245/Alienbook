-- Regression tests for the generic RLS/grants sweep (scripts/qa/rls-sweep.cjs) and migration 20261201000100.
--   1. catalogue invariants the sweep checks on every run (RLS everywhere, no anon writes, definer search_path, …)
--   2. RLS-SWEEP-1: staff identities / staff-internal fields are not column-readable by beings
--   3. RLS-SWEEP-2: private.notify / private.touch_activity are not executable by API roles; SECURITY DEFINER paths still notify
--   4. RLS-SWEEP-4: view counts of posts the caller cannot see are not disclosed (post_view_count / record_post_view)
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
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{}', true); end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
create function pg_temp.must_fail(_name text, _sql text, _pattern text default '.') returns void language plpgsql as $$
declare msg text;
begin
  begin execute _sql; insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then get stacked diagnostics msg = message_text; insert into t_results values (_name, msg ~* _pattern, msg);
  end;
end $$;
create function pg_temp.value_of(_sql text) returns text language plpgsql as $$
declare v text; begin execute _sql into v; return v; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── 1. catalogue invariants ─────────────────────────────────────────────
select pg_temp.check('every public table has RLS enabled',
  not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity),
  (select string_agg(relname, ', ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity));
select pg_temp.check('no API role owns a public table (owners bypass RLS)',
  not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and pg_get_userbyid(c.relowner) in ('anon', 'authenticated', 'authenticator')));
select pg_temp.check('anon holds no write privilege on any public table',
  not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
                 and (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE')
                      or has_table_privilege('anon', c.oid, 'TRUNCATE') or has_table_privilege('anon', c.oid, 'REFERENCES') or has_table_privilege('anon', c.oid, 'TRIGGER'))),
  (select string_agg(c.relname, ', ') from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
      and (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE'))));
select pg_temp.check('anon holds no column-level INSERT/UPDATE on any public table',
  not exists (select 1 from information_schema.column_privileges where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT', 'UPDATE')));
select pg_temp.check('authenticated holds no TRUNCATE/REFERENCES/TRIGGER on public tables',
  not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
                 and (has_table_privilege('authenticated', c.oid, 'TRUNCATE') or has_table_privilege('authenticated', c.oid, 'REFERENCES') or has_table_privilege('authenticated', c.oid, 'TRIGGER'))));
select pg_temp.check('every SECURITY DEFINER function in public/private pins search_path',
  not exists (select 1 from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
                 and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%')),
  (select string_agg(p.oid::regprocedure::text, ', ') from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) x where x like 'search_path=%')));
select pg_temp.check('API roles cannot CREATE in public/private (definer search_path=public stays safe)',
  not (has_schema_privilege('anon', 'public', 'CREATE') or has_schema_privilege('authenticated', 'public', 'CREATE')
       or has_schema_privilege('anon', 'private', 'CREATE') or has_schema_privilege('authenticated', 'private', 'CREATE')));
select pg_temp.check('no admin_* function is executable by anon',
  not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')),
  (select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and has_function_privilege('anon', p.oid, 'EXECUTE')));
select pg_temp.check('no write policy is USING/WITH CHECK (true)',
  not exists (select 1 from pg_policies where schemaname in ('public', 'storage') and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
                 and (btrim(coalesce(qual, '')) = 'true' or btrim(coalesce(with_check, '')) = 'true')));
select pg_temp.check('views readable by API roles are security_invoker',
  not exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
                 and (has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'SELECT'))
                 and not coalesce(c.reloptions::text[] && array['security_invoker=on', 'security_invoker=true'], false)));
select pg_temp.check('storage write policies are scoped to the caller''s folder',
  not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
                 and not (coalesce(qual, '') || coalesce(with_check, '') ~ 'auth\.uid\(\)' and coalesce(qual, '') || coalesce(with_check, '') ~ 'foldername')));

-- ── fixtures ────────────────────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('7a000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'rlss_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'rlss_' || h)::jsonb, now(), now()
  from (values (1, 'reporter'), (2, 'staff'), (3, 'author')) v(n, h);
update public.profiles set onboarding_complete = true, is_test = true where id::text like '7a000000-0000-4000-8000-%';
insert into public.user_roles (user_id, role) values ('7a000000-0000-4000-8000-000000000002', 'moderator');
insert into public.transmissions (id, author_id, content) values ('7b000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000003', 'rls sweep fixture post');
insert into public.transmissions (id, author_id, content, visibility) values ('7b000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000003', 'rls sweep followers-only post', 'followers');
insert into public.post_views (transmission_id, viewer_id) values ('7b000000-0000-4000-8000-000000000001', '7a000000-0000-4000-8000-000000000002'),
                                                                   ('7b000000-0000-4000-8000-000000000005', '7a000000-0000-4000-8000-000000000001');
insert into public.reports (id, reporter_id, target_type, target_id, reason, details, status, priority, assigned_to, resolved_by, resolved_at, resolution, resolution_note)
values ('7b000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000001', 'transmission', '7b000000-0000-4000-8000-000000000001', 'spam', 'reporter details',
        'resolved', 2, '7a000000-0000-4000-8000-000000000002', '7a000000-0000-4000-8000-000000000002', now(), 'no_action', 'internal staff note');
insert into public.moderation_appeals (id, user_id, target_type, target_id, message, status, decided_by, decided_at, decision_note)
values ('7b000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000003', 'transmission', '7b000000-0000-4000-8000-000000000001',
        'please review this decision', 'upheld', '7a000000-0000-4000-8000-000000000002', now(), 'note for the appellant');
insert into public.app_settings (key, value, is_public, description, updated_by) values ('rls_sweep.test_flag', '1', true, 'test', '7a000000-0000-4000-8000-000000000002');
insert into public.announcements (id, title, body, is_active, created_by) values ('7b000000-0000-4000-8000-000000000004', 'rls sweep test', 'body', true, '7a000000-0000-4000-8000-000000000002');

-- ── 2. RLS-SWEEP-1: staff identities are not column-readable ────────────
select pg_temp.check('catalogue: staff columns are not granted to API roles',
  not (has_column_privilege('authenticated', 'public.reports', 'assigned_to', 'SELECT') or has_column_privilege('authenticated', 'public.reports', 'resolved_by', 'SELECT')
       or has_column_privilege('authenticated', 'public.reports', 'priority', 'SELECT') or has_column_privilege('authenticated', 'public.reports', 'resolution_note', 'SELECT')
       or has_column_privilege('authenticated', 'public.moderation_appeals', 'decided_by', 'SELECT')
       or has_column_privilege('anon', 'public.app_settings', 'updated_by', 'SELECT') or has_column_privilege('authenticated', 'public.app_settings', 'updated_by', 'SELECT')
       or has_column_privilege('anon', 'public.announcements', 'created_by', 'SELECT') or has_column_privilege('authenticated', 'public.announcements', 'created_by', 'SELECT')
       or has_table_privilege('anon', 'public.reports', 'SELECT') or has_table_privilege('anon', 'public.moderation_appeals', 'SELECT')));

select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('reporter cannot read who resolved the report', $$select resolved_by from public.reports$$, 'permission denied');
select pg_temp.must_fail('reporter cannot read who the report is assigned to', $$select assigned_to from public.reports$$, 'permission denied');
select pg_temp.must_fail('reporter cannot read the staff-internal priority', $$select priority from public.reports$$, 'permission denied');
select pg_temp.must_fail('reporter cannot read the staff-internal resolution note', $$select resolution_note from public.reports$$, 'permission denied');
select pg_temp.check('reporter still reads the own report (columns the app selects)',
  pg_temp.value_of($$select status || '/' || resolution || '/' || details from public.reports where id = '7b000000-0000-4000-8000-000000000002'$$) = 'resolved/no_action/reporter details');
select pg_temp.check('reporter still cannot read other beings'' reports',
  pg_temp.value_of($$select count(*)::text from public.reports where reporter_id <> '7a000000-0000-4000-8000-000000000001'$$) = '0');

select pg_temp.as_user('7a000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('appellant cannot read which staff member decided the appeal', $$select decided_by from public.moderation_appeals$$, 'permission denied');
select pg_temp.check('appellant still reads the decision and its note',
  pg_temp.value_of($$select status || '/' || decision_note from public.moderation_appeals where id = '7b000000-0000-4000-8000-000000000003'$$) = 'upheld/note for the appellant');

select pg_temp.as_anon();
select pg_temp.must_fail('anon cannot read who changed a public setting', $$select updated_by from public.app_settings$$, 'permission denied');
select pg_temp.check('anon still reads public settings', pg_temp.value_of($$select value::text from public.app_settings where key = 'rls_sweep.test_flag'$$) = '1');
select pg_temp.check('anon still cannot read private settings', pg_temp.value_of($$select count(*)::text from public.app_settings where not is_public$$) = '0');
select pg_temp.must_fail('anon cannot read which staff member wrote an announcement', $$select created_by from public.announcements$$, 'permission denied');
select pg_temp.check('anon still reads announcements', pg_temp.value_of($$select title from public.announcements where id = '7b000000-0000-4000-8000-000000000004'$$) = 'rls sweep test');
select pg_temp.must_fail('anon reads no reports at all', $$select id from public.reports$$, 'permission denied');

-- ── 3. RLS-SWEEP-2: forged notifications ────────────────────────────────
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('a being cannot call private.notify directly',
  $$select private.notify('7a000000-0000-4000-8000-000000000003', '7a000000-0000-4000-8000-000000000002', 'system', 'profile', '7a000000-0000-4000-8000-000000000003', '{"text":"forged"}', null)$$, 'permission denied');
select pg_temp.must_fail('a being cannot call private.touch_activity for someone else',
  $$select private.touch_activity('7a000000-0000-4000-8000-000000000003')$$, 'permission denied');
select pg_temp.as_anon();
select pg_temp.must_fail('anon cannot call private.notify', $$select private.notify(null, null, 'system', null, null, '{}', null)$$, 'permission denied');
-- SECURITY DEFINER paths still deliver notifications (follow → follows_after_change → private.notify)
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select public.follow_user('7a000000-0000-4000-8000-000000000003');
select pg_temp.as_owner();
select pg_temp.check('a follow still notifies through the SECURITY DEFINER trigger',
  exists (select 1 from public.notifications where user_id = '7a000000-0000-4000-8000-000000000003' and actor_id = '7a000000-0000-4000-8000-000000000001'));
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select public.touch_activity();
select pg_temp.as_owner();
select pg_temp.check('public.touch_activity() (SECURITY DEFINER wrapper) still works',
  exists (select 1 from public.user_activity_days where user_id = '7a000000-0000-4000-8000-000000000001'));

-- ── 4. RLS-SWEEP-4: view-count oracle ──────────────────────────────────
-- 02 never follows the author (03); 01 follows 03 since section 3. Fixture views: public post by 02, followers-only post by 01.
select pg_temp.as_user('7a000000-0000-4000-8000-000000000002');
select pg_temp.check('post_view_count of an invisible followers-only post is 0 for a stranger',
  public.post_view_count('7b000000-0000-4000-8000-000000000005') = 0);
select pg_temp.check('record_post_view of an invisible post answers 0 for a stranger',
  public.record_post_view('7b000000-0000-4000-8000-000000000005') = 0);
select pg_temp.check('post_view_count of a visible post is unchanged', public.post_view_count('7b000000-0000-4000-8000-000000000001') = 1);
select pg_temp.check('record_post_view does not recount a view from the same day', public.record_post_view('7b000000-0000-4000-8000-000000000001') = 1);
select pg_temp.as_user('7a000000-0000-4000-8000-000000000001');
select pg_temp.check('a follower sees the followers-only post''s view count', public.post_view_count('7b000000-0000-4000-8000-000000000005') = 1);
select pg_temp.check('record_post_view still counts a new viewer of a visible post', public.record_post_view('7b000000-0000-4000-8000-000000000001') = 2);
select pg_temp.as_anon();
select pg_temp.check('anon: invisible post 0, public post still counted, guests not recorded',
  public.post_view_count('7b000000-0000-4000-8000-000000000005') = 0 and public.record_post_view('7b000000-0000-4000-8000-000000000001') = 2);
select pg_temp.as_user('7a000000-0000-4000-8000-000000000003');
select pg_temp.check('the author sees the view count of the own followers-only post', public.post_view_count('7b000000-0000-4000-8000-000000000005') = 1);
select pg_temp.as_owner();
select pg_temp.check('the stranger''s call recorded no view of the invisible post',
  (select count(*) from public.post_views where transmission_id = '7b000000-0000-4000-8000-000000000005') = 1);

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'rls sweep tests failed'; end if; end $$;
rollback;
