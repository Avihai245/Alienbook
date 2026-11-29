-- 000910 — Security hardening, phase B. Apply right after the new site is live (with 000900): the current
-- production site may still create conversations/polls directly, list storage, read votes/award_gifts or call
-- the legacy karma/role RPCs, which the new site never does. Findings: docs/reports/security-review.md.

-- C-1 / M-9: conversations and their members are created only by start_conversation (SECURITY DEFINER).
drop policy if exists "conversations: creator insert" on public.conversations;
drop policy if exists "conversation_members: creator insert" on public.conversation_members;
revoke insert on public.conversations, public.conversation_members from anon, authenticated;

-- L-8: polls only through create_poll (2–4 options, 80 characters).
drop policy if exists "Authors create options" on public.poll_options;
drop policy if exists "Authors create polls" on public.polls;
revoke insert on public.polls, public.poll_options from anon, authenticated;

-- M-4: public buckets stay public by URL (/object/public/…); listing is limited to the owner's own folder
-- (needed by account deletion cleanup), so followers-only / private media can no longer be enumerated.
drop policy if exists "post-media public read" on storage.objects;
drop policy if exists "post-media: owner list" on storage.objects;
create policy "post-media: owner list" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "profile-images public read" on storage.objects;
drop policy if exists "profile-images: owner list" on storage.objects;
create policy "profile-images: owner list" on storage.objects for select to authenticated
  using (bucket_id = 'profile-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- M-3 / L-2: legacy karma RPCs (SECURITY DEFINER, bypass community/visibility rules) — not used by the new site.
revoke execute on function public.cosmic_community_standing(uuid), public.cosmic_karma(uuid), public.cosmic_karma_breakdown(uuid),
  public.cosmic_karma_leaderboard(integer, uuid), public.cosmic_karma_rising(integer), public.user_karma(uuid),
  public.transmission_score(uuid) from public, anon, authenticated;
grant execute on function public.cosmic_community_standing(uuid), public.cosmic_karma(uuid), public.cosmic_karma_breakdown(uuid),
  public.cosmic_karma_leaderboard(integer, uuid), public.cosmic_karma_rising(integer), public.user_karma(uuid),
  public.transmission_score(uuid) to service_role;

-- L-1 / I-5: role and membership oracles are not callable anonymously (policies for signed-in roles still use them).
revoke execute on function public.has_role(uuid, public.app_role), public.is_admin(uuid), public.is_conversation_member(uuid, uuid),
  public.is_conversation_creator(uuid, uuid), public.ad_campaign_spend_cents(uuid) from public, anon;
grant execute on function public.has_role(uuid, public.app_role), public.is_admin(uuid), public.is_conversation_member(uuid, uuid),
  public.is_conversation_creator(uuid, uuid), public.ad_campaign_spend_cents(uuid) to authenticated, service_role;
-- I-6: the unaudited legacy campaign review path (ad_review_decide is the audited one).
revoke execute on function public.admin_review_campaign(uuid, text, text) from public, anon, authenticated;

-- L-2: legacy votes table (unused by the new site) and award gifts are no longer world-readable.
drop policy if exists "Votes readable by all" on public.votes;
revoke insert, update, delete on public.votes from anon, authenticated;
drop policy if exists "Award gifts readable by all" on public.award_gifts;
drop policy if exists "award_gifts: giver or recipient" on public.award_gifts;
create policy "award_gifts: giver or recipient" on public.award_gifts for select to authenticated
  using (giver_id = (select auth.uid())
         or exists (select 1 from public.transmissions t where t.id = transmission_id and t.author_id = (select auth.uid())));
