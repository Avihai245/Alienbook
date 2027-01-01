-- Every World on the profile: the being, the Federation tag, the collection and the homes of a member, and how many people play now.
-- Reads only. A profile that the viewer may not see gives nothing, and neither does somebody who plays alone.

create or replace function public.world_card(_handle text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); p public.profiles; s jsonb; me boolean;
begin
  select * into p from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if p.id is null then return null; end if;
  me := coalesce(p.id = v, false);
  if not me then
    if not private.is_active_user(p.id) or (v is not null and private.is_blocked_pair(v, p.id)) then return null; end if;
    if p.is_protected and not private.follows(v, p.id) then return null; end if;
  end if;
  select l.save into s from private.world_lives l where l.user_id = p.id;
  if s is null or (not me and s->'alone' = 'true'::jsonb) then return null; end if;
  -- Only these parts of the game leave the server. Where somebody stopped, and what they own in credits, stay private.
  return jsonb_build_object(
    'hidden', s->'alone' = 'true'::jsonb,
    'save', (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(s) e
              where e.key in ('v', 'being', 'woman', 'chosen', 'pass', 'duty', 'karma', 'ships', 'ship', 'cars', 'car', 'rooms', 'seen', 'found', 'signals', 'jobs')),
    'met', (select count(*) from private.world_meets m where m.user_id = p.id),
    'homes', (select coalesce(jsonb_agg(jsonb_build_object('world', l.world, 'name', l.name, 'floor', h.floor) order by h.bought_at), '[]'::jsonb)
                from private.world_homes h join private.world_lots l on l.id = h.lot where h.user_id = p.id));
end $$;

/** How many members are in every world right now. Numbers only, no names. */
create or replace function public.world_now() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.world, x.n), '{}'::jsonb)
    from (select h.world, count(*) n from private.world_here h where h.seen_at > now() - interval '75 seconds' group by h.world) x
$$;

-- What people say about a piece of evidence. A post written in the game links to our page on the case, with the piece at the end of the address.
create index if not exists transmissions_evidence on public.transmissions (link_url, created_at desc) where link_url like '%?every-world=%';
create or replace function public.world_talk(_link text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('count', count(*), 'posts', coalesce(jsonb_agg(x.j order by x.created_at desc) filter (where x.n <= 4), '[]'::jsonb))
    from (select t.created_at, row_number() over (order by t.created_at desc) n,
                 jsonb_build_object('id', t.id, 'text', left(t.content, 280), 'at', t.created_at, 'handle', p.handle, 'name', p.display_name, 'avatar', p.avatar_url,
                   'replies', (select count(*) from public.transmissions r where r.parent_id = t.id and r.deleted_at is null and r.moderation_state = 'visible')) j
            from public.transmissions t join public.profiles p on p.id = t.author_id
           where t.link_url = _link and t.link_url like '%?every-world=%' and t.parent_id is null and t.deleted_at is null
             and private.is_active_user(t.author_id) and private.can_view_transmission(t.id, (select auth.uid()))
           order by t.created_at desc limit 100) x
$$;

revoke all on function public.world_card(text), public.world_now(), public.world_talk(text) from public;
grant execute on function public.world_card(text), public.world_now(), public.world_talk(text) to anon, authenticated;
