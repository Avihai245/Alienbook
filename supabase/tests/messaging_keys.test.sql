-- Messaging key backups and message key copies (migration 20261130000600_messaging_keys.sql).
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/messaging_keys.test.sql
begin;
set client_min_messages = warning;
\o /dev/null

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to anon, authenticated;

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
create function pg_temp.as_owner_with(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', case when _uid is null then '{}' else json_build_object('sub', _uid, 'role', 'authenticated')::text end, true);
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
-- a syntactically valid ab1 public key (65 bytes: 0x04 + 64) and its fingerprint, from a seed byte
create function pg_temp.pk(_seed int) returns text language sql immutable as $$
  select 'ab1:p256:' || replace(encode(decode('04' || repeat(lpad(to_hex(_seed), 2, '0'), 64), 'hex'), 'base64'), E'\n', '');
$$;
create function pg_temp.fp(_seed int) returns text language sql immutable as $$
  select encode(substring(sha256(decode('04' || repeat(lpad(to_hex(_seed), 2, '0'), 64), 'hex')) from 1 for 16), 'hex');
$$;
-- a 32-byte proof token in base64, from a seed byte
create function pg_temp.tok(_seed int) returns text language sql immutable as $$
  select encode(decode(repeat(lpad(to_hex(_seed), 2, '0'), 32), 'hex'), 'base64');
$$;
create function pg_temp.kdf(_iter int) returns jsonb language sql immutable as $$
  select jsonb_build_object('alg', 'pbkdf2-sha256', 'iter', _iter, 'salt', encode(decode(repeat('ab', 16), 'hex'), 'base64'));
$$;
create function pg_temp.blob(_len int) returns text language sql immutable as $$ select 'abk1:' || repeat('x', _len - 5); $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures (as postgres) ──────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('60000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'mk_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'mk_' || h)::jsonb, now(), now()
  from (values (1,'owner'), (2,'peer'), (3,'staff'), (4,'stranger'), (5,'leaver')) v(n, h);
update public.profiles set onboarding_complete = true where id::text like '60000000-0000-4000-8000-00000000000%';
insert into public.user_roles (user_id, role) values ('60000000-0000-4000-8000-000000000003', 'super_admin');
insert into public.user_keys (user_id, public_key)
select ('60000000-0000-4000-8000-00000000000' || n)::uuid, pg_temp.pk(n) from generate_series(1, 5) n
on conflict (user_id) do update set public_key = excluded.public_key;
-- a DM between owner and peer with one message
insert into public.conversations (id, type, created_by) values ('61000000-0000-4000-8000-000000000001', 'dm', '60000000-0000-4000-8000-000000000001');
insert into public.conversation_members (conversation_id, user_id) values
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001'),
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002');
insert into public.messages (id, conversation_id, sender_id, ciphertext, nonce)
values ('62000000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'ab1:{"v":1}', 'AAAAAAAAAAAAAAAA');

select pg_temp.check('fixture: fingerprint helper matches the client definition',
  private.key_fingerprint(pg_temp.pk(1)) = pg_temp.fp(1) and private.key_fingerprint('garbage') is null);

-- ── table hardening ─────────────────────────────────────────────────────
select pg_temp.check('RLS is enabled on both tables',
  (select bool_and(relrowsecurity) from pg_class where oid in ('public.key_backups'::regclass, 'public.message_key_copies'::regclass)));
select pg_temp.check('neither table is in a realtime publication',
  not exists (select 1 from pg_publication_tables where schemaname = 'public' and tablename in ('key_backups', 'message_key_copies')));
select pg_temp.check('anon and service_role hold no privilege on key_backups',
  not exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'key_backups' and grantee in ('anon', 'service_role', 'PUBLIC'))
  and not exists (select 1 from information_schema.column_privileges where table_schema = 'public' and table_name = 'key_backups' and grantee in ('anon', 'service_role', 'PUBLIC')));
select pg_temp.check('authenticated may read metadata columns only (never ciphertext or auth_hash) and cannot write',
  (select array_agg(column_name::text order by column_name::text) from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'key_backups' and grantee = 'authenticated')
  = array['created_at', 'kdf', 'key_fingerprint', 'method', 'updated_at', 'user_id', 'version']
  and not exists (select 1 from information_schema.column_privileges where table_schema = 'public' and table_name = 'key_backups' and grantee = 'authenticated' and privilege_type <> 'SELECT'));

-- ── anon ────────────────────────────────────────────────────────────────
select pg_temp.as_anon();
select pg_temp.must_fail('anon cannot read key_backups', $$select count(*) from public.key_backups$$, 'permission denied');
select pg_temp.must_fail('anon cannot read message_key_copies', $$select count(*) from public.message_key_copies$$, 'permission denied');
select pg_temp.must_fail('anon cannot call key_backup_fetch', $$select public.key_backup_fetch('code', pg_temp.tok(1))$$, 'permission denied');
select pg_temp.must_fail('anon cannot call key_backup_put', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'permission denied');
select pg_temp.must_fail('anon cannot call key_backup_remove', $$select public.key_backup_remove()$$, 'permission denied');

-- ── owner: store ────────────────────────────────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000001');
insert into t_out select 'put', public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(1400), pg_temp.fp(1));
select pg_temp.check('owner stores a backup', (select (v ->> 'ok')::boolean from t_out where k = 'put'));
select pg_temp.check('owner reads own metadata',
  (select count(*) = 1 and bool_and(method = 'code' and version = 1 and key_fingerprint = pg_temp.fp(1) and (kdf ->> 'iter')::int = 10000) from public.key_backups));
select pg_temp.must_fail('owner cannot select the blob directly', $$select ciphertext from public.key_backups$$, 'permission denied');
select pg_temp.must_fail('owner cannot select the token hash', $$select auth_hash from public.key_backups$$, 'permission denied');
select pg_temp.must_fail('select * is refused (it would include the blob)', $$select * from public.key_backups$$, 'permission denied');
select pg_temp.must_fail('no direct insert', $$insert into public.key_backups (user_id, method, version, kdf, key_fingerprint, auth_hash, ciphertext)
  values ('60000000-0000-4000-8000-000000000001', 'passphrase', 1, pg_temp.kdf(600000), pg_temp.fp(1), sha256('x'), pg_temp.blob(100))$$, 'permission denied');
select pg_temp.must_fail('no direct update', $$update public.key_backups set key_fingerprint = pg_temp.fp(9)$$, 'permission denied');
select pg_temp.must_fail('no direct delete', $$delete from public.key_backups$$, 'permission denied');

-- ── bounded size and versioned parameters ───────────────────────────────
select pg_temp.must_fail('blob larger than 4096 characters is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(4097), pg_temp.fp(1))$$, 'invalid backup');
select pg_temp.must_fail('blob without the abk1 prefix is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), repeat('x', 200), pg_temp.fp(1))$$, 'invalid backup');
select pg_temp.must_fail('tiny blob is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), 'abk1:x', pg_temp.fp(1))$$, 'invalid backup');
select pg_temp.must_fail('unknown KDF version is refused', $$select public.key_backup_put('code', 2, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('unknown KDF algorithm is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000) || '{"alg":"md5"}', pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('extra KDF fields are refused (bounded jsonb)', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000) || jsonb_build_object('junk', repeat('x', 5000)), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('passphrase below 600000 iterations is refused', $$select public.key_backup_put('passphrase', 1, pg_temp.kdf(599999), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('absurd iteration count is refused', $$select public.key_backup_put('passphrase', 1, pg_temp.kdf(5000001), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('short salt is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000) || '{"salt":"AAAA"}', pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unsupported backup parameters');
select pg_temp.must_fail('unknown method is refused', $$select public.key_backup_put('sms', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(1))$$, 'unknown backup method');
select pg_temp.must_fail('malformed proof token is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), 'short', pg_temp.blob(200), pg_temp.fp(1))$$, 'invalid backup token');
select pg_temp.must_fail('a backup for a key I do not publish is refused', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(200), pg_temp.fp(2))$$, 'not for your current encryption key');
select public.key_backup_put('passphrase', 1, pg_temp.kdf(600000), pg_temp.tok(7), pg_temp.blob(300), pg_temp.fp(1));
select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(1), pg_temp.blob(1500), pg_temp.fp(1));
select pg_temp.check('at most one row per method: a second put replaces the first', (select count(*) = 2 from public.key_backups));

-- ── owner: fetch ────────────────────────────────────────────────────────
insert into t_out select 'fetch_ok', public.key_backup_fetch('code', pg_temp.tok(1));
select pg_temp.check('right token releases the blob with its parameters',
  (select (v ->> 'ok')::boolean and v ->> 'ciphertext' = pg_temp.blob(1500) and v ->> 'key_fingerprint' = pg_temp.fp(1) and (v -> 'kdf' ->> 'iter')::int = 10000 from t_out where k = 'fetch_ok'));
insert into t_out select 'fetch_bad', public.key_backup_fetch('code', pg_temp.tok(2));
insert into t_out select 'fetch_cross', public.key_backup_fetch('code', pg_temp.tok(7));
insert into t_out select 'fetch_garbage', public.key_backup_fetch('code', 'zzz');
select pg_temp.check('wrong token, the other slot''s token and a malformed token all get the same answer, with nothing else in it',
  (select count(*) = 3 and bool_and(v = '{"ok": false}'::jsonb) from t_out where k in ('fetch_bad', 'fetch_cross', 'fetch_garbage')));

-- ── another being ───────────────────────────────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000004');
select pg_temp.check('a stranger sees no backup rows', (select count(*) = 0 from public.key_backups));
insert into t_out select 'stranger_fetch', public.key_backup_fetch('code', pg_temp.tok(1));
select pg_temp.check('a stranger holding the owner''s token gets the same "no" as for a wrong token (and it is the answer for "no backup" too)',
  (select v = '{"ok": false}'::jsonb from t_out where k = 'stranger_fetch'));
insert into t_out select 'stranger_remove', public.key_backup_remove();
select pg_temp.check('a stranger''s remove touches nothing', (select (v ->> 'removed')::int = 0 from t_out where k = 'stranger_remove'));
select pg_temp.must_fail('a stranger cannot store a backup under the owner''s key', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(4), pg_temp.blob(200), pg_temp.fp(1))$$, 'not for your current encryption key');

-- ── staff (super_admin with an aal2 session) ────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000003', 'aal2');
select pg_temp.check('staff see no backup rows of other beings', (select count(*) = 0 from public.key_backups));
select pg_temp.must_fail('staff cannot select the blob', $$select ciphertext from public.key_backups$$, 'permission denied');
select pg_temp.check('staff see no key copies of other beings', (select count(*) = 0 from public.message_key_copies));
insert into t_out select 'staff_fetch', public.key_backup_fetch('code', pg_temp.tok(1));
select pg_temp.check('staff get nothing from key_backup_fetch for another being', (select v = '{"ok": false}'::jsonb from t_out where k = 'staff_fetch'));
select pg_temp.as_owner_with(null);
select pg_temp.check('the owner''s rows are intact', (select count(*) = 2 from public.key_backups where user_id = '60000000-0000-4000-8000-000000000001'));
select pg_temp.check('no admin-console function mentions the backup or key-copy tables',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname in ('public', 'private') and (p.proname like 'admin\_%' or obj_description(p.oid, 'pg_proc') like 'admin-console%')
                 and p.prosrc ~* 'key_backups|message_key_copies'),
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and (p.proname like 'admin\_%' or obj_description(p.oid, 'pg_proc') like 'admin-console%') and p.prosrc ~* 'key_backups|message_key_copies'));
select pg_temp.check('only the backup RPCs, the key-change trigger and the owner''s data export touch key_backups',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname in ('public', 'private') and p.prosrc ~* 'key_backups'
                 and p.proname not in ('key_backup_put', 'key_backup_fetch', 'key_backup_remove', 'user_keys_after_change', 'export_my_data', 'export_my_data_core')),
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.prosrc ~* 'key_backups'));
select pg_temp.check('no view exposes the backup table',
  not exists (select 1 from pg_views where schemaname in ('public', 'private') and definition ~* 'key_backups|message_key_copies'));

-- The owner's own data export may list the backup (metadata) but never the blob or the token hash.
select pg_temp.as_user('60000000-0000-4000-8000-000000000001');
do $$
declare t text;
begin
  if to_regprocedure('public.export_my_data()') is not null then
    execute 'select public.export_my_data()::text' into t;
    perform pg_temp.check('export_my_data never contains the encrypted key or the token hash',
      position(pg_temp.blob(1500) in t) = 0 and position(pg_temp.blob(300) in t) = 0 and t !~ 'auth_hash'
      and position(encode(sha256(decode(pg_temp.tok(1), 'base64')), 'hex') in t) = 0);
  end if;
end $$;

-- ── throttling of wrong attempts ────────────────────────────────────────
select pg_temp.as_owner_with(null);
select pg_temp.check('wrong attempts were recorded for the caller, right ones were not',
  (select count(*) = 3 from private.rate_events where user_id = '60000000-0000-4000-8000-000000000001' and kind = 'key_backup_fail')
  and (select count(*) = 1 from private.rate_events where user_id = '60000000-0000-4000-8000-000000000004' and kind = 'key_backup_fail'));
select pg_temp.as_user('60000000-0000-4000-8000-000000000001');
select public.key_backup_fetch('code', pg_temp.tok(100 + n)) from generate_series(1, 7) n;
select pg_temp.must_fail('after 10 wrong attempts in an hour the function refuses, even with the right token',
  $$select public.key_backup_fetch('code', pg_temp.tok(1))$$, 'rate_limited');
select pg_temp.as_user('60000000-0000-4000-8000-000000000002');
insert into t_out select 'peer_fetch', public.key_backup_fetch('code', pg_temp.tok(1));
select pg_temp.check('the lock-out is per account', (select v = '{"ok": false}'::jsonb from t_out where k = 'peer_fetch'));

-- ── message key copies ──────────────────────────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000001');
insert into public.message_key_copies (user_id, message_id, key_fingerprint, wrapped)
values ('60000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001', pg_temp.fp(1), repeat('A', 80));
select pg_temp.check('a member stores a key copy for a message they can read', (select count(*) = 1 from public.message_key_copies));
select pg_temp.must_fail('a key copy must be for the key I publish',
  $$update public.message_key_copies set key_fingerprint = pg_temp.fp(2)$$, 'row-level security');
select pg_temp.must_fail('a key copy has a fixed size',
  $$update public.message_key_copies set wrapped = repeat('A', 5000)$$, 'message_key_copies_wrapped_check');
select pg_temp.must_fail('created_at is server-set',
  $$update public.message_key_copies set created_at = now() - interval '1 year'$$, 'permission denied');
select pg_temp.must_fail('a key copy cannot be filed under another being',
  $$insert into public.message_key_copies (user_id, message_id, key_fingerprint, wrapped)
    values ('60000000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000001', pg_temp.fp(2), repeat('A', 80))$$, 'row-level security');
select pg_temp.as_user('60000000-0000-4000-8000-000000000002');
select pg_temp.check('the other member cannot see my key copies', (select count(*) = 0 from public.message_key_copies));
select pg_temp.as_user('60000000-0000-4000-8000-000000000004');
select pg_temp.check('a stranger cannot see key copies', (select count(*) = 0 from public.message_key_copies));
select pg_temp.must_fail('a stranger cannot attach a key copy to a message they cannot read',
  $$insert into public.message_key_copies (user_id, message_id, key_fingerprint, wrapped)
    values ('60000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001', pg_temp.fp(4), repeat('A', 80))$$, 'row-level security');
select pg_temp.as_anon();
select pg_temp.must_fail('anon cannot write key copies',
  $$insert into public.message_key_copies (user_id, message_id, key_fingerprint, wrapped)
    values ('60000000-0000-4000-8000-000000000004', '62000000-0000-4000-8000-000000000001', pg_temp.fp(4), repeat('A', 80))$$, 'permission denied');

-- ── remove ──────────────────────────────────────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000001');
insert into t_out select 'remove_one', public.key_backup_remove('passphrase');
select pg_temp.check('owner removes one slot', (select (v ->> 'removed')::int = 1 from t_out where k = 'remove_one') and (select count(*) = 1 and bool_and(method = 'code') from public.key_backups));
select pg_temp.must_fail('remove refuses an unknown method', $$select public.key_backup_remove('sms')$$, 'unknown backup method');

-- ── key reset: backups of the previous key go with it ───────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000002');
select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(2), pg_temp.blob(200), pg_temp.fp(2));
update public.user_keys set public_key = pg_temp.pk(2) where user_id = '60000000-0000-4000-8000-000000000002';
select pg_temp.check('re-publishing the same key keeps the backup', (select count(*) = 1 from public.key_backups));
update public.user_keys set public_key = pg_temp.pk(22) where user_id = '60000000-0000-4000-8000-000000000002';
select pg_temp.check('publishing a different key (reset) deletes the backup of the old key', (select count(*) = 0 from public.key_backups));
select pg_temp.must_fail('the old backup cannot be put back for the new key', $$select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(2), pg_temp.blob(200), pg_temp.fp(2))$$, 'not for your current encryption key');
update public.user_keys set public_key = pg_temp.pk(33) where user_id = '60000000-0000-4000-8000-000000000001';
select pg_temp.check('a being cannot change another being''s published key (so cannot trigger the deletion of their backup)',
  (select public_key = pg_temp.pk(1) from public.user_keys where user_id = '60000000-0000-4000-8000-000000000001'));
select pg_temp.as_owner_with(null);
select pg_temp.check('the owner''s backup survived the attempt', (select count(*) = 1 from public.key_backups where user_id = '60000000-0000-4000-8000-000000000001'));

-- ── account deletion ────────────────────────────────────────────────────
select pg_temp.as_user('60000000-0000-4000-8000-000000000005');
select public.key_backup_put('code', 1, pg_temp.kdf(10000), pg_temp.tok(5), pg_temp.blob(200), pg_temp.fp(5));
select public.key_backup_put('passphrase', 1, pg_temp.kdf(600000), pg_temp.tok(6), pg_temp.blob(200), pg_temp.fp(5));
select pg_temp.as_owner_with(null);
select pg_temp.check('fixture: the leaving being has two backups', (select count(*) = 2 from public.key_backups where user_id = '60000000-0000-4000-8000-000000000005'));
select pg_temp.as_user('60000000-0000-4000-8000-000000000005');
select public.delete_my_account('mk_leaver');
select pg_temp.as_owner_with(null);
select pg_temp.check('deleting the account deletes its backups',
  not exists (select 1 from public.key_backups where user_id = '60000000-0000-4000-8000-000000000005')
  and not exists (select 1 from public.profiles where id = '60000000-0000-4000-8000-000000000005'));
delete from auth.users where id = '60000000-0000-4000-8000-000000000001';
select pg_temp.check('deleting a being (admin path) deletes its backups and key copies',
  not exists (select 1 from public.key_backups where user_id = '60000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.message_key_copies where user_id = '60000000-0000-4000-8000-000000000001'));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner_with(null);
\o
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'messaging key tests failed'; end if; end $$;
rollback;
