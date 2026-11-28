-- Rollback of phase B (privacy + signup hardening). Restores whole-row profile reads, client-inserted
-- notifications and the original signup trigger. Non-destructive.
begin;
grant select on public.profiles to anon, authenticated;
revoke update on public.profiles from authenticated;
grant update (profile_link, mission, handle, species, aura_color, onboarding_complete, dimension_tier, frequency, display_name, bio,
              avatar_url, banner_url, location, links) on public.profiles to authenticated;
drop index if exists public.uq_profiles_handle_lower;
create policy "profiles_update" on public.profiles as permissive for update to public using ((( SELECT auth.uid() AS uid) = id));
create policy "user_keys_select" on public.user_keys as permissive for select to authenticated using (true);
create policy "user_keys_update" on public.user_keys as permissive for update to authenticated using ((( SELECT auth.uid() AS uid) = user_id));
grant insert on public.notifications to authenticated;
create policy "notifications: attributable insert" on public.notifications as permissive for insert to authenticated
  with check (((( SELECT auth.uid() AS uid) IS NOT NULL) AND (COALESCE((payload ->> 'handle'::text), ''::text) = COALESCE(( SELECT profiles.handle FROM profiles WHERE (profiles.id = ( SELECT auth.uid() AS uid))), ''::text))));
drop trigger if exists on_auth_user_registration_gate on auth.users;
drop function if exists private.registration_gate();
\i supabase/rollback/_original_handle_new_user.sql
commit;
