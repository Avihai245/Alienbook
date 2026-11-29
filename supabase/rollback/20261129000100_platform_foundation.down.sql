-- The foundation migration is additive (new columns with defaults, new tables, backfills).
-- Rolling back the application does not require removing them, and removing them would delete data
-- written after release (notification preferences, follow requests, reports metadata, audit log…).
-- Only the karma view is restored to its original definition:
begin;
create or replace view public.karma_events with (security_invoker = on) as
  select t.author_id as recipient_id, v.user_id as giver_id, 'post'::text as facet, t.community_id, 3::numeric as base_points, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id where v.value = 1 and t.parent_id is null and v.user_id <> t.author_id
  union all
  select t.author_id, v.user_id, 'comment'::text, t.community_id, 2::numeric, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id where v.value = 1 and t.parent_id is not null and v.user_id <> t.author_id
  union all
  select p.author_id, c.author_id, 'helpfulness'::text, p.community_id, 3::numeric, c.created_at
    from public.transmissions c join public.transmissions p on p.id = c.parent_id where c.author_id <> p.author_id
  union all
  select t.author_id, v.user_id, 'curator'::text, t.community_id, 2::numeric, v.created_at
    from public.votes v join public.transmissions t on t.id = v.transmission_id
   where v.value = 1 and t.parent_id is null and v.user_id <> t.author_id and (coalesce(t.link_url, '') <> '' or (t.media_urls is not null and array_length(t.media_urls, 1) > 0))
  union all
  select f.following_id, f.follower_id, 'resonators'::text, null::uuid, 5::numeric, f.created_at from public.follows f where f.follower_id <> f.following_id;
commit;
-- DESTRUCTIVE (only if explicitly approved): drop the new tables/columns. Not recommended.
