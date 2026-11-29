-- 20261201000200 — ads fixes found by the end-to-end targeting run (e2e/ads-targeting.spec.ts).
--   ad_why: "You recently posted with #tag" was computed from ANY of the viewer's posts, including followers-only posts,
--   posts in private communities and posts of protected accounts. Since 20261130000800 (M-2) only public posts make a
--   being targetable by hashtag (private.ad_public_hashtag_user), so a campaign targeting #a and #b shown to a viewer who
--   used #a publicly and #b only to followers could explain itself with "#b" — a reason that is not why the ad was shown.
--   The hashtag reason now uses exactly the targeting predicate (and the most recent matching post, deterministically).
-- Function body only; no data or grants change (CREATE OR REPLACE keeps the existing EXECUTE grants).
create or replace function public.ad_why(_ad uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); r record; p record; reasons text[] := '{}'; nm text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select b.name as advertiser, c.id as campaign_id, t.species, t.communities, t.hashtags, t.locations into r
    from public.ad_creatives cr join public.ad_campaigns c on c.id = cr.campaign_id join public.businesses b on b.id = c.business_id
    left join public.ad_targeting t on t.campaign_id = c.id
   where cr.id = _ad and cr.review_status = 'approved';
  if r.campaign_id is null then raise exception 'ad not found' using errcode = 'P0002'; end if;
  select pr.species::text as sp, lower(coalesce(pr.location, '')) as loc into p from public.profiles pr where pr.id = v;
  -- Only reasons that are true for this viewer are shown; the rest of the audience definition stays private.
  if cardinality(coalesce(r.species, '{}')) > 0 and p.sp = any (r.species) then reasons := reasons || format('Your lineage is %s', initcap(p.sp)); end if;
  if cardinality(coalesce(r.communities, '{}')) > 0 then
    select c.name into nm from public.community_members m join public.communities c on c.id = m.community_id
     where m.user_id = v and m.community_id = any (r.communities) order by c.name limit 1;
    if nm is not null then reasons := reasons || format('You are a member of %s', nm); end if;
  end if;
  if cardinality(coalesce(r.hashtags, '{}')) > 0 then
    -- the same posts targeting uses (private.ad_public_hashtag_user): public, visible, not in a non-public community,
    -- not from a protected account — never a followers-only post, which can neither target nor explain an ad
    select h.tag into nm from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
     where x.author_id = v and x.created_at > now() - interval '90 days' and h.tag = any (r.hashtags)
       and x.visibility = 'public' and x.moderation_state = 'visible' and x.deleted_at is null
       and (x.community_id is null or exists (select 1 from public.communities co where co.id = x.community_id and co.visibility = 'public'))
       and not exists (select 1 from public.profiles pp where pp.id = v and pp.is_protected)
     order by x.created_at desc, h.tag limit 1;
    if nm is not null then reasons := reasons || format('You recently posted with #%s', nm); end if;
  end if;
  if cardinality(coalesce(r.locations, '{}')) > 0 and exists (select 1 from unnest(r.locations) l where strpos(p.loc, l) > 0) then
    reasons := reasons || 'The location on your profile matches'::text;
  end if;
  if cardinality(reasons) = 0 then reasons := array['This advertiser is reaching beings across Alienbook']; end if;
  return jsonb_build_object('advertiser', r.advertiser, 'reasons', to_jsonb(reasons));
end $$;

