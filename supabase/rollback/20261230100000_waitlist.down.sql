-- Rolls back 20261230100000_waitlist. Deletes the waitlist: export it first (Admin → Waitlist → Download).
create or replace function private.registration_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.setting_bool('registration.open', true) and coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'admin' then
    raise exception 'Sign-ups are currently closed' using errcode = '42501';
  end if;
  return new;
end $$;
drop function if exists public.waitlist_join(text, text, text), public.waitlist_status(uuid), public.waitlist_leave(uuid),
  public.admin_waitlist(text, text, integer, integer), public.admin_waitlist_set(uuid[], integer, boolean), public.admin_waitlist_remove(uuid), public.admin_waitlist_export();
drop function if exists private.waitlist_json(private.waitlist);
drop function if exists private.waitlist_ip();
drop table if exists private.waitlist, private.waitlist_hits, private.waitlist_salt;
delete from public.app_settings where key = 'registration.waitlist_only';
