-- Alienbook production readiness — migration 8/8 (PHASE B): privacy + signup hardening
-- Apply TOGETHER WITH the new frontend. The previous site read profiles with select('*') and
-- inserted notifications from the browser; both stop working after this migration (by design).
-- Rollback: supabase/rollback/20261129000900_phase_b_privacy_signup.down.sql

-- ─────────────── profiles: column-level read and write privileges ───────────────
-- Private columns (wallet balance, invite code, referrer, staff flag, onboarding state, test flag,
-- moderation notes, last activity) are readable only through get_my_profile()/admin RPCs.
revoke select on public.profiles from anon, authenticated;
grant select (id, handle, display_name, species, aura_color, dimension_tier, rank, bio, created_at, frequency, mission,
              profile_link, is_demo, avatar_url, banner_url, location, links, is_protected, account_status,
              followers_count, following_count, posts_count) on public.profiles to anon, authenticated;

-- rank and dimension_tier are derived from Frequency (get_frequency); balances are server-side only.
revoke update on public.profiles from authenticated;
grant update (display_name, handle, bio, species, aura_color, frequency, mission, profile_link, onboarding_complete,
              avatar_url, banner_url, location, links) on public.profiles to authenticated;

-- Handles are unique regardless of case (all current handles are lowercase; verified before release).
create unique index if not exists uq_profiles_handle_lower on public.profiles (lower(handle));

-- Duplicate legacy policies (identical rules exist under other names).
drop policy if exists "profiles_update" on public.profiles;
drop policy if exists "user_keys_select" on public.user_keys;
drop policy if exists "user_keys_update" on public.user_keys;

-- ─────────────── notifications: only the server creates them ───────────────
drop policy if exists "notifications: attributable insert" on public.notifications;
revoke insert on public.notifications from authenticated, anon;

-- ─────────────── signup: sanitised handle + invite attribution ───────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reserved text[] := array['admin','administrator','alienbook','support','help','root','system','moderator','mod','staff','official','security','api','www','settings','explore','feed','auth','login','signup','profile','post','null','undefined','ali'];
  base text; final text; n integer := 0; ref uuid; dn text;
begin
  base := lower(regexp_replace(coalesce(nullif(new.raw_user_meta_data->>'handle', ''), split_part(coalesce(new.email, ''), '@', 1), ''), '[^A-Za-z0-9_]', '', 'g'));
  base := left(base, 20);
  if char_length(base) < 3 then base := left(coalesce(nullif(base, ''), 'being') || substr(md5(new.id::text), 1, 6), 20); end if;
  if base = any(reserved) then base := left(base || '_' || substr(md5(new.id::text), 1, 4), 20); end if;
  final := base;
  while exists (select 1 from public.profiles where lower(handle) = final) loop
    n := n + 1;
    final := left(base, 14) || '_' || substr(md5(new.id::text || n::text), 1, 5);
  end loop;
  dn := left(btrim(coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), final)), 50);
  if char_length(dn) = 0 then dn := final; end if;
  select id into ref from public.profiles where invite_code is not null and invite_code = nullif(btrim(new.raw_user_meta_data->>'ref'), '');
  insert into public.profiles (id, handle, display_name, onboarding_complete, referred_by)
  values (new.id, final, dn, false, ref)
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Registration switch (admin setting registration.open). Blocks new auth users at the database level.
create or replace function private.registration_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.setting_bool('registration.open', true) and coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'admin' then
    raise exception 'Sign-ups are currently closed' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_registration_gate on auth.users;
create trigger on_auth_user_registration_gate before insert on auth.users for each row execute function private.registration_gate();
