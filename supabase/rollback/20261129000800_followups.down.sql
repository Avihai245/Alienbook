-- Restores self-service channel creation (pre-release behaviour). export_my_data keeps its wider
-- coverage (re-run migration 000400 to restore the narrower version if ever needed).
begin;
drop policy if exists "channels: staff manage" on public.channels;
create policy "Users create own channels" on public.channels for insert to authenticated with check ((( SELECT auth.uid() AS uid) = created_by));
create policy "Users manage own channels" on public.channels for update to authenticated using ((( SELECT auth.uid() AS uid) = created_by)) with check ((( SELECT auth.uid() AS uid) = created_by));
create policy "Users delete own channels" on public.channels for delete to authenticated using ((( SELECT auth.uid() AS uid) = created_by));
commit;
