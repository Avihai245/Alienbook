-- Alienbook production readiness — follow-ups found during integration and review.
-- Rollback: supabase/rollback/20261129000800_followups.down.sql

-- Academy catalog (channels) is curated content: only staff may create/edit/delete entries.
-- Previously any signed-in being could insert/update their own rows, including price and holder.
drop policy if exists "Users create own channels" on public.channels;
drop policy if exists "Users manage own channels" on public.channels;
drop policy if exists "Users delete own channels" on public.channels;
create policy "channels: staff manage" on public.channels for all to authenticated
  using (private.is_staff(array['super_admin','admin'])) with check (private.is_staff(array['super_admin','admin']));
