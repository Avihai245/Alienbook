-- Rollback of 20261130000600_messaging_keys.sql.
-- Restores the previous behaviour (one device key per being, no backup API) and KEEPS the data: the two
-- tables stay in place with every API privilege and policy removed, so nothing can read or write them
-- until the forward migration is applied again (it is re-runnable and picks the rows up unchanged).
-- To discard the data as well, run afterwards:
--   drop table if exists public.message_key_copies; drop table if exists public.key_backups;
drop trigger if exists user_keys_after_change on public.user_keys;
drop function if exists private.user_keys_after_change();

drop function if exists public.key_backup_put(text, int, jsonb, text, text, text);
drop function if exists public.key_backup_fetch(text, text);
drop function if exists public.key_backup_remove(text);
drop function if exists private.key_backup_kdf_ok(text, int, jsonb);

do $$
begin
  if to_regclass('public.key_backups') is not null then
    drop policy if exists "key_backups: owner read" on public.key_backups;
    revoke all on public.key_backups from public, anon, authenticated, service_role;
  end if;
  if to_regclass('public.message_key_copies') is not null then
    drop policy if exists "message_key_copies: owner read" on public.message_key_copies;
    drop policy if exists "message_key_copies: owner insert" on public.message_key_copies;
    drop policy if exists "message_key_copies: owner update" on public.message_key_copies;
    drop policy if exists "message_key_copies: owner delete" on public.message_key_copies;
    revoke all on public.message_key_copies from public, anon, authenticated, service_role;
  end if;
end $$;
-- The insert/update policies used this helper; it goes after them.
drop function if exists private.key_fingerprint(text);

delete from public.app_settings
 where key in ('limits.key_backup_attempts_per_hour', 'limits.key_backup_attempts_per_day', 'limits.key_backup_changes_per_day');
delete from private.rate_events where kind in ('key_backup_fail', 'key_backup_put');
