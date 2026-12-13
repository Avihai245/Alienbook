-- Lineage League: learning karma this week (since Monday 00:00 UTC), summed per lineage, plus the top seekers.
-- Real beings only (Guides are excluded). Public, aggregate, read-only.
create or replace function public.lineage_league() returns jsonb language sql stable security definer set search_path = '' as $$
  with wk as (select date_trunc('week', now() at time zone 'utc') at time zone 'utc' as since),
  ev as (
    select e.user_id, e.points, coalesce(p.species::text, 'human') species, p.handle, p.display_name
    from public.learning_events e join public.profiles p on p.id = e.user_id, wk
    where e.created_at >= wk.since and coalesce(p.is_demo, false) = false
  )
  select jsonb_build_object(
    'since', (select since from wk),
    'lineages', coalesce((select jsonb_agg(jsonb_build_object('species', species, 'points', pts, 'seekers', n) order by pts desc)
                          from (select species, sum(points) pts, count(distinct user_id) n from ev group by species) x), '[]'::jsonb),
    'seekers', coalesce((select jsonb_agg(jsonb_build_object('handle', handle, 'name', display_name, 'species', species, 'points', pts) order by pts desc)
                         from (select handle, max(display_name) display_name, max(species) species, sum(points) pts from ev group by handle order by pts desc limit 10) y), '[]'::jsonb)
  );
$$;
grant execute on function public.lineage_league() to anon, authenticated;
