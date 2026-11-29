-- Alienbook phase 2 — messaging: multi-device end-to-end encryption (QA-06).
-- Additive and re-runnable. Rollback: supabase/rollback/20261130000600_messaging_keys.down.sql
-- Design and threat model: docs/07-messaging-encryption.md
--
-- A being still has ONE identity key (public half in user_keys, unchanged semantics, C-1 untouched).
-- What is new:
--   public.key_backups        the identity private key, encrypted in the browser with a key derived from a
--                             recovery code or a passphrase (scheme "abk1"). The server stores an opaque blob,
--                             the KDF parameters and SHA-256 of an authentication token derived from the same
--                             secret. It can release the blob to a new device; it can never open it.
--   public.message_key_copies message keys re-wrapped by a device that still holds a previous identity key
--                             (one-time upgrade of keys created before this migration, or a key rotation
--                             done on a device that had the old key), so restored devices can read that
--                             older history. Wrapped with a key only the identity private key can derive.
--
-- Nothing in this file can decrypt a message or a backup, and no admin-console RPC reads these tables
-- (supabase/tests/messaging_keys.test.sql checks both).

-- ───────────────────────── helpers ─────────────────────────
-- Same fingerprint the client shows: first 16 bytes of SHA-256(raw P-256 point), hex.
create or replace function private.key_fingerprint(_public_key text) returns text
language sql immutable set search_path = '' as $$
  select case when _public_key ~ '^ab1:p256:[A-Za-z0-9+/]{87}=$'
              then encode(substring(sha256(decode(substr(_public_key, 10), 'base64')) from 1 for 16), 'hex') end;
$$;
revoke execute on function private.key_fingerprint(text) from public, anon;
grant execute on function private.key_fingerprint(text) to authenticated;

-- ───────────────────────── key_backups ─────────────────────────
create table if not exists public.key_backups (
  user_id         uuid        not null references public.profiles(id) on delete cascade,
  method          text        not null,
  version         smallint    not null,
  kdf             jsonb       not null,
  key_fingerprint text        not null,
  auth_hash       bytea       not null,
  ciphertext      text        not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (user_id, method),
  constraint key_backups_method_check      check (method in ('code', 'passphrase')),
  constraint key_backups_version_check     check (version = 1),
  constraint key_backups_fingerprint_check check (key_fingerprint ~ '^[0-9a-f]{32}$'),
  constraint key_backups_auth_hash_check   check (octet_length(auth_hash) = 32),
  constraint key_backups_ciphertext_check  check (char_length(ciphertext) between 32 and 4096 and ciphertext ~ '^abk1:'),
  constraint key_backups_kdf_check         check (pg_column_size(kdf) <= 512)
);
-- Databases that ran an earlier draft of this file named the column "verifier".
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'key_backups' and column_name = 'verifier') then
    alter table public.key_backups rename column verifier to auth_hash;
    alter table public.key_backups rename constraint key_backups_verifier_check to key_backups_auth_hash_check;
  end if;
end $$;
comment on table public.key_backups is
  'E2EE identity key backups, encrypted client-side (abk1). ciphertext and auth_hash are never selectable through the API; the blob is released only by key_backup_fetch() to its owner, with attempt throttling.';

alter table public.key_backups enable row level security;
revoke all on public.key_backups from public, anon, authenticated, service_role;
-- Metadata only: the blob and auth_hash have no column grant, so even the owner reads them through the RPC.
grant select (user_id, method, version, kdf, key_fingerprint, created_at, updated_at) on public.key_backups to authenticated;
drop policy if exists "key_backups: owner read" on public.key_backups;
create policy "key_backups: owner read" on public.key_backups for select to authenticated
  using (user_id = (select auth.uid()));

-- KDF parameters are versioned. Version 1: PBKDF2-HMAC-SHA-256, 16–32 byte salt.
-- A passphrase must use at least 600 000 iterations; a recovery code carries 150 bits of entropy, so its
-- iteration count is not what protects it (the client still refuses anything below these floors, so a
-- tampered row cannot make it derive a cheap token from a real passphrase).
create or replace function private.key_backup_kdf_ok(_method text, _version int, _kdf jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    _version = 1
    and jsonb_typeof(_kdf) = 'object'
    and (select count(*) from jsonb_object_keys(_kdf)) = 3
    and _kdf ->> 'alg' = 'pbkdf2-sha256'
    and jsonb_typeof(_kdf -> 'iter') = 'number'
    and (_kdf ->> 'iter') ~ '^[0-9]{4,7}$'
    and (_kdf ->> 'iter')::int between (case _method when 'passphrase' then 600000 else 10000 end) and 5000000
    and jsonb_typeof(_kdf -> 'salt') = 'string'
    and (_kdf ->> 'salt') ~ '^[A-Za-z0-9+/]{22,43}={0,2}$'
    and octet_length(decode(_kdf ->> 'salt', 'base64')) between 16 and 32, false);
$$;
revoke execute on function private.key_backup_kdf_ok(text, int, jsonb) from public, anon, authenticated;

-- Store or replace one of my backups. The blob must be for the key I currently publish.
create or replace function public.key_backup_put(_method text, _version int, _kdf jsonb, _auth text, _ciphertext text, _key_fingerprint text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); fp text; at timestamptz;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _method is null or _method not in ('code', 'passphrase') then raise exception 'unknown backup method' using errcode = '22023'; end if;
  if not private.key_backup_kdf_ok(_method, _version, _kdf) then raise exception 'unsupported backup parameters' using errcode = '22023'; end if;
  if _auth is null or _auth !~ '^[A-Za-z0-9+/]{43}=$' then raise exception 'invalid backup token' using errcode = '22023'; end if;
  if _ciphertext is null or char_length(_ciphertext) not between 32 and 4096 or _ciphertext !~ '^abk1:' then
    raise exception 'invalid backup' using errcode = '22023';
  end if;
  select private.key_fingerprint(k.public_key) into fp from public.user_keys k where k.user_id = v;
  if fp is null or _key_fingerprint is distinct from fp then
    raise exception 'this backup is not for your current encryption key' using errcode = '22023';
  end if;
  perform private.rate_limit('backup changes',
    (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'key_backup_put' and e.at > now() - interval '1 day'),
    private.setting_int('limits.key_backup_changes_per_day', 30));
  insert into private.rate_events (user_id, kind) values (v, 'key_backup_put');
  insert into public.key_backups (user_id, method, version, kdf, key_fingerprint, auth_hash, ciphertext)
  values (v, _method, _version, _kdf, fp, sha256(decode(_auth, 'base64')), _ciphertext)
  on conflict (user_id, method) do update
     set version = excluded.version, kdf = excluded.kdf, key_fingerprint = excluded.key_fingerprint,
         auth_hash = excluded.auth_hash, ciphertext = excluded.ciphertext, updated_at = now()
  returning updated_at into at;
  return jsonb_build_object('ok', true, 'method', _method, 'updated_at', at);
end $$;
revoke execute on function public.key_backup_put(text, int, jsonb, text, text, text) from public, anon;
grant execute on function public.key_backup_put(text, int, jsonb, text, text, text) to authenticated;

-- Release my encrypted backup to a device that proves it knows the secret (token derived from it).
-- A wrong token is recorded and answered with the same {"ok": false} whether or not a backup exists;
-- after too many failures the function refuses for the rest of the window (PT429). The failure is returned,
-- not raised, so the attempt row is committed.
create or replace function public.key_backup_fetch(_method text, _auth text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r public.key_backups%rowtype; given bytea;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  perform private.rate_limit('recovery attempts',
    (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'key_backup_fail' and e.at > now() - interval '1 hour'),
    private.setting_int('limits.key_backup_attempts_per_hour', 10));
  perform private.rate_limit('recovery attempts',
    (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'key_backup_fail' and e.at > now() - interval '1 day'),
    private.setting_int('limits.key_backup_attempts_per_day', 30));
  given := case when _auth ~ '^[A-Za-z0-9+/]{43}=$' then sha256(decode(_auth, 'base64')) end;
  select * into r from public.key_backups b where b.user_id = v and b.method = _method;
  if given is null or r.user_id is null or r.auth_hash <> given then
    insert into private.rate_events (user_id, kind) values (v, 'key_backup_fail');
    return jsonb_build_object('ok', false);
  end if;
  return jsonb_build_object('ok', true, 'method', r.method, 'version', r.version, 'kdf', r.kdf,
                            'key_fingerprint', r.key_fingerprint, 'ciphertext', r.ciphertext);
end $$;
revoke execute on function public.key_backup_fetch(text, text) from public, anon;
grant execute on function public.key_backup_fetch(text, text) to authenticated;

-- Remove one of my backups, or all of them (_method null).
create or replace function public.key_backup_remove(_method text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); n int;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  if _method is not null and _method not in ('code', 'passphrase') then raise exception 'unknown backup method' using errcode = '22023'; end if;
  delete from public.key_backups b where b.user_id = v and (_method is null or b.method = _method);
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'removed', n);
end $$;
revoke execute on function public.key_backup_remove(text) from public, anon;
grant execute on function public.key_backup_remove(text) to authenticated;

-- A backup always belongs to the key that is published: when the identity key is replaced (reset) or
-- removed, backups of the previous key are deleted in the same transaction.
create or replace function private.user_keys_after_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.key_backups b where b.user_id = old.user_id;
    return old;
  end if;
  if new.public_key is distinct from old.public_key then
    delete from public.key_backups b
     where b.user_id = new.user_id and b.key_fingerprint is distinct from private.key_fingerprint(new.public_key);
  end if;
  return new;
end $$;
revoke execute on function private.user_keys_after_change() from public, anon, authenticated;
drop trigger if exists user_keys_after_change on public.user_keys;
create trigger user_keys_after_change after update or delete on public.user_keys
  for each row execute function private.user_keys_after_change();

-- ───────────────────────── message_key_copies ─────────────────────────
create table if not exists public.message_key_copies (
  user_id         uuid        not null references public.profiles(id) on delete cascade,
  message_id      uuid        not null references public.messages(id) on delete cascade,
  key_fingerprint text        not null,
  wrapped         text        not null,
  created_at      timestamptz not null default now(),
  primary key (user_id, message_id),
  constraint message_key_copies_fingerprint_check check (key_fingerprint ~ '^[0-9a-f]{32}$'),
  constraint message_key_copies_wrapped_check     check (wrapped ~ '^[A-Za-z0-9+/]{80}$')
);
comment on table public.message_key_copies is
  'Per-message AES keys re-wrapped by their owner for the owner''s current identity key (AES-GCM, key derived from the identity private key). Opaque to the server; owner-only.';
-- on delete cascade from messages looks rows up by message_id
create index if not exists message_key_copies_message_idx on public.message_key_copies (message_id);

alter table public.message_key_copies enable row level security;
revoke all on public.message_key_copies from public, anon, authenticated, service_role;
-- created_at is server-set (no column grant). The key columns are updatable because PostgREST's upsert
-- names every column in ON CONFLICT DO UPDATE; the update policy re-checks ownership and visibility.
grant select, delete on public.message_key_copies to authenticated;
grant insert (user_id, message_id, key_fingerprint, wrapped) on public.message_key_copies to authenticated;
grant update (user_id, message_id, key_fingerprint, wrapped) on public.message_key_copies to authenticated;

drop policy if exists "message_key_copies: owner read" on public.message_key_copies;
create policy "message_key_copies: owner read" on public.message_key_copies for select to authenticated
  using (user_id = (select auth.uid()));
-- Only for messages I can read (the subquery runs under the caller's RLS on messages: members only),
-- and only for the key I currently publish.
drop policy if exists "message_key_copies: owner insert" on public.message_key_copies;
create policy "message_key_copies: owner insert" on public.message_key_copies for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.messages m where m.id = message_id)
              and key_fingerprint = (select private.key_fingerprint(k.public_key) from public.user_keys k where k.user_id = (select auth.uid())));
drop policy if exists "message_key_copies: owner update" on public.message_key_copies;
create policy "message_key_copies: owner update" on public.message_key_copies for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.messages m where m.id = message_id)
              and key_fingerprint = (select private.key_fingerprint(k.public_key) from public.user_keys k where k.user_id = (select auth.uid())));
drop policy if exists "message_key_copies: owner delete" on public.message_key_copies;
create policy "message_key_copies: owner delete" on public.message_key_copies for delete to authenticated
  using (user_id = (select auth.uid()));

-- Recovery throttling settings (private, readable through private.setting_int only).
insert into public.app_settings (key, value, description, is_public)
select v.key, v.value::jsonb, v.description, false
  from (values
    ('limits.key_backup_attempts_per_hour', '10', 'Wrong recovery code / passphrase attempts allowed per account per hour'),
    ('limits.key_backup_attempts_per_day',  '30', 'Wrong recovery code / passphrase attempts allowed per account per day'),
    ('limits.key_backup_changes_per_day',   '30', 'Key backup writes (new code, passphrase change) per account per day')
  ) v(key, value, description)
 where not exists (select 1 from public.app_settings s where s.key = v.key);
