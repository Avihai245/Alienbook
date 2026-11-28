-- Alienbook — discovery & settings slice: tribe (species) browsing for /explore?tribe=<species>
-- Two read RPCs; no tables or columns change.
--   discover_beings(_species, _limit, _offset): active beings of a species who allow being found in
--     search (privacy_settings.show_in_search), excluding blocked pairs. SECURITY DEFINER because other
--     beings' privacy_settings rows are RLS-private; it returns only the public profile fields.
--   get_tribe_feed(_species, _before, _before_id, _limit): top-level transmissions whose author belongs to
--     the species, keyset-paginated like get_feed. SECURITY INVOKER: transmission RLS decides visibility,
--     and private.hidden_for_viewer applies the caller's mutes / muted words / dissonance.
-- Rollback: supabase/rollback/20261129000740_discovery_settings.down.sql

create or replace function public.discover_beings(_species text, _limit integer default 30, _offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as v)
  select coalesce(jsonb_agg(private.profile_json(x.p) order by x.ord), '[]'::jsonb) from (
    select p, row_number() over (order by p.followers_count desc, p.created_at desc, p.id) as ord
      from public.profiles p, me
     where p.species::text = lower(btrim(coalesce(_species, '')))
       and p.account_status = 'active'
       and not private.is_blocked_pair(me.v, p.id)
       and (p.id = me.v or not exists (select 1 from public.privacy_settings ps where ps.user_id = p.id and not ps.show_in_search))
     order by p.followers_count desc, p.created_at desc, p.id
     offset greatest(coalesce(_offset, 0), 0)
     limit least(greatest(coalesce(_limit, 30), 1), 50)
  ) x;
$$;

create or replace function public.get_tribe_feed(_species text, _before timestamptz default null, _before_id uuid default null, _limit integer default 30)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50);
        sp text := lower(btrim(coalesce(_species, ''))); items jsonb; rows_n integer; next jsonb;
begin
  with page as (
    select t from public.transmissions t
     where t.parent_id is null and t.deleted_at is null
       and exists (select 1 from public.profiles p where p.id = t.author_id and p.species::text = sp and p.account_status = 'active')
       and (_before is null or (t.created_at, t.id) < (_before, coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
       and not private.hidden_for_viewer(t, v)
     order by t.created_at desc, t.id desc
     limit lim
  )
  select jsonb_agg(private.post_json(p.t, v) order by (p.t).created_at desc, (p.t).id desc), count(*) into items, rows_n from page p;
  if coalesce(rows_n, 0) = lim then
    next := jsonb_build_object('before', (items -> (lim - 1)) ->> 'created_at', 'before_id', (items -> (lim - 1)) ->> 'id');
  end if;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', next);
end $$;

revoke execute on function public.discover_beings(text, integer, integer), public.get_tribe_feed(text, timestamptz, uuid, integer) from public;
grant execute on function public.discover_beings(text, integer, integer), public.get_tribe_feed(text, timestamptz, uuid, integer) to anon, authenticated;
