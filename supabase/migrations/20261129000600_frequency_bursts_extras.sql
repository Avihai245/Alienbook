-- Alienbook production readiness — migration 7/8: Frequency (karma), Bursts, link previews
-- Frequency uses the design's ladder (ab-newworld.js): 3D Dormant 0 → 12D Source 4000.
-- Karma counts only real rows (never the inflated historical demo counters):
--   given:    4 × posts, 2 × replies, 1 × resonate/activate/transmit given
--   received: 0.5 × resonate/activate/transmit received, 1 × replies received, 2 × followers
-- profiles.rank (0–6) = ladder index; profiles.dimension_tier (3/5/7/12) = 3D–4D→3, 5D–6D→5, 7D–9D→7, 12D→12.
-- Rollback: supabase/rollback/20261129000600_frequency_bursts_extras.down.sql

create or replace function private.frequency_karma(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with c as (
    select
      (select count(*) from public.transmissions where author_id = _uid and parent_id is null and deleted_at is null) as posts,
      (select count(*) from public.transmissions where author_id = _uid and parent_id is not null and deleted_at is null) as replies,
      (select count(*) from public.reactions where user_id = _uid and type in ('resonate','activate','transmit')) as given,
      (select count(*) from public.reactions r join public.transmissions t on t.id = r.transmission_id
        where t.author_id = _uid and r.user_id <> _uid and r.type in ('resonate','activate','transmit')) as received,
      (select count(*) from public.transmissions c join public.transmissions p on p.id = c.parent_id
        where p.author_id = _uid and c.author_id is distinct from _uid) as replies_received,
      (select count(*) from public.follows where following_id = _uid) as followers
  )
  select jsonb_build_object(
    'posts', posts, 'replies', replies, 'given', given, 'received', received, 'replies_received', replies_received, 'followers', followers,
    'karma', round(posts * 4 + replies * 2 + given * 1 + received * 0.5 + replies_received * 1 + followers * 2)::int,
    'given_points', posts * 4 + replies * 2 + given,
    'received_points', round(received * 0.5 + replies_received + followers * 2)::int)
  from c;
$$;

create or replace function private.level_index(_karma integer) returns integer
language sql immutable set search_path = '' as $$
  select case when _karma >= 4000 then 6 when _karma >= 2000 then 5 when _karma >= 1000 then 4
              when _karma >= 500 then 3 when _karma >= 200 then 2 when _karma >= 50 then 1 else 0 end;
$$;

-- Returns a being's Frequency; for the caller's own profile it also syncs rank / dimension_tier.
create or replace function public.get_frequency(_handle text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid; k jsonb; idx integer; v uuid := (select auth.uid());
begin
  if _handle is null then uid := v; else select id into uid from public.profiles where lower(handle) = lower(btrim(_handle, '@ ')); end if;
  if uid is null then return null; end if;
  k := private.frequency_karma(uid);
  idx := private.level_index((k ->> 'karma')::int);
  if uid = v then
    update public.profiles set rank = idx,
      dimension_tier = case when idx >= 6 then 12 when idx >= 4 then 7 when idx >= 2 then 5 else 3 end
     where id = uid and (rank is distinct from idx or dimension_tier is distinct from case when idx >= 6 then 12 when idx >= 4 then 7 when idx >= 2 then 5 else 3 end);
  end if;
  return k || jsonb_build_object('level_index', idx);
end $$;
revoke execute on function public.get_frequency(text) from public;
grant execute on function public.get_frequency(text) to anon, authenticated;

-- Active Bursts (24h ephemeral transmissions) for the stories rail: followed beings + own first.
create or replace function public.get_bursts(_limit integer default 60) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.post_json(x.row, (select auth.uid())) order by
           (x.author_id = (select auth.uid())) desc, private.viewer_follows(x.author_id) desc, x.created_at desc), '[]'::jsonb)
    from (select t as row, t.author_id, t.created_at from public.transmissions t
           where t.is_burst and t.expires_at > now() and t.parent_id is null and t.deleted_at is null
           order by t.created_at desc limit least(greatest(_limit, 1), 120)) x;
$$;

-- Batch view recording (one request per screenful instead of one per card).
create or replace function public.record_post_views(_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); tid uuid;
begin
  if uid is null then return; end if;
  foreach tid in array (select array_agg(distinct x) from unnest(_ids[1:50]) x) loop
    if private.can_view_transmission(tid, uid) and not exists (
         select 1 from public.post_views v where v.transmission_id = tid and v.viewer_id = uid
            and v.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') then
      insert into public.post_views (transmission_id, viewer_id) values (tid, uid);
    end if;
  end loop;
end $$;
revoke execute on function public.record_post_views(uuid[]) from public, anon;
grant execute on function public.record_post_views(uuid[]) to authenticated;

-- Link previews are written only by the link-preview Edge Function (service role); readers use
-- the public cache. Keep the cache table small: one row per URL.
revoke insert, update, delete on public.link_previews from authenticated;

-- Species population (real counts) for tribes / species library.
create or replace function public.species_population() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(coalesce(species::text, 'unknown'), n), '{}'::jsonb)
    from (select species, count(*) n from public.profiles where account_status = 'active' group by species) s;
$$;
