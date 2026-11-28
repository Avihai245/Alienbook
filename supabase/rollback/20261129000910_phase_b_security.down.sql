-- Rollback of 000910: restores the policies and grants that existed before it (production baseline + 000500).
-- Baseline grants: supabase/baseline/prod_grants_2026-11-28.sql (functions default to EXECUTE for PUBLIC).
drop policy if exists "conversations: creator insert" on public.conversations;
create policy "conversations: creator insert" on public.conversations as permissive for insert to authenticated
  with check ((select auth.uid()) = created_by);
drop policy if exists "conversation_members: creator insert" on public.conversation_members;
create policy "conversation_members: creator insert" on public.conversation_members as permissive for insert to authenticated
  with check (exists (select 1 from public.conversations c where c.id = conversation_members.conversation_id and c.created_by = (select auth.uid())));
grant insert on public.conversations, public.conversation_members to anon, authenticated;

drop policy if exists "Authors create options" on public.poll_options;
create policy "Authors create options" on public.poll_options as permissive for insert to authenticated
  with check (exists (select 1 from public.polls p join public.transmissions t on t.id = p.transmission_id
                       where p.id = poll_options.poll_id and t.author_id = (select auth.uid())));
drop policy if exists "Authors create polls" on public.polls;
create policy "Authors create polls" on public.polls as permissive for insert to authenticated
  with check (exists (select 1 from public.transmissions t where t.id = polls.transmission_id and t.author_id = (select auth.uid())));
grant insert on public.polls, public.poll_options to anon, authenticated;

drop policy if exists "post-media: owner list" on storage.objects;
drop policy if exists "post-media public read" on storage.objects;
create policy "post-media public read" on storage.objects for select to anon, authenticated using (bucket_id = 'post-media');
drop policy if exists "profile-images: owner list" on storage.objects;
drop policy if exists "profile-images public read" on storage.objects;
create policy "profile-images public read" on storage.objects as permissive for select to public using (bucket_id = 'profile-images');

grant execute on function public.cosmic_community_standing(uuid), public.cosmic_karma(uuid), public.cosmic_karma_breakdown(uuid),
  public.cosmic_karma_leaderboard(integer, uuid), public.cosmic_karma_rising(integer), public.user_karma(uuid),
  public.transmission_score(uuid) to public;
grant execute on function public.has_role(uuid, public.app_role), public.is_admin(uuid), public.is_conversation_member(uuid, uuid),
  public.is_conversation_creator(uuid, uuid), public.ad_campaign_spend_cents(uuid) to public;
grant execute on function public.admin_review_campaign(uuid, text, text) to authenticated;

drop policy if exists "Votes readable by all" on public.votes;
create policy "Votes readable by all" on public.votes as permissive for select to public using (true);
grant insert, update, delete on public.votes to anon, authenticated;
drop policy if exists "award_gifts: giver or recipient" on public.award_gifts;
drop policy if exists "Award gifts readable by all" on public.award_gifts;
create policy "Award gifts readable by all" on public.award_gifts as permissive for select to public using (true);
