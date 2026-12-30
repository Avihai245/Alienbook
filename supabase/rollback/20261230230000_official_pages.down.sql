-- Undoes 20261230230000_official_pages.sql: the news goes back to the Guides and the five pages are removed, with the
-- posts, questions and votes they published themselves. Technology stories leave the Wire.
update public.transmissions t set author_id = m.old_author, root_author_id = m.old_author from private.official_moved m where t.id = m.transmission_id;
update public.transmissions r set root_author_id = m.old_author from private.official_moved m where r.root_id = m.transmission_id;
delete from public.guide_shares where ref like 'note:%';
update public.transmissions t set deleted_at = now() from private.official_pages o where t.author_id = o.id and t.deleted_at is null;
delete from auth.users u using private.official_pages o where u.id = o.id;
update public.profiles p set posts_count = (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is null and t.deleted_at is null)
 where p.id in (select old_author from private.official_moved);
create or replace function private.room_for(_ref text) returns uuid language sql stable set search_path = '' as $$
  select c.id from public.communities c where c.status = 'active' and c.slug = case
    when _ref like 'wire:%' then (select case w.topic when 'space' then 'sky-watch' when 'frontier' then 'ancient-records' else 'the-record' end
                                    from public.wire_items w where w.id::text = substr(_ref, 6))
    when _ref like 'archive:%' or _ref like 'timeline:%' then 'the-record'
    when _ref like 'lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e04:%' then 'mind-practice'
    when _ref ~ '^lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e0[123]:' then 'ancient-records'
    when _ref ~ '^lesson:(420ba07a|6ddb3491|1174170f)-' then 'sky-watch'
    else 'the-record' end
$$;
drop function if exists private.official_post(text), private.page_of_story(text, text), private.same_story(text, text), private.headline_words(text);
drop table if exists private.official_moved, private.official_notes, private.official_pages;
delete from public.wire_items where topic = 'tech';
alter table public.wire_items drop constraint if exists wire_items_topic_check;
alter table public.wire_items add constraint wire_items_topic_check check (topic in ('disclosure', 'space', 'frontier'));

create or replace function private.guide_desk_post() returns uuid
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  b record;
  desk text[];
  author uuid;
  path text;
  url text;
  body text;
  tid uuid;
begin
  -- The freshest Wire brief of the last 48 hours that nobody has shared, backed by at least two real sources
  -- (Google News redirects do not count), and not a TV, streaming or event listing.
  select br.ref, br.kind, br.title, br.summary, br.question, w.topic into b
    from public.briefs br join public.wire_items w on w.id::text = substr(br.ref, 6)
   where br.kind = 'wire' and br.status = 'done' and br.headline_ours
     and br.updated_at > now() - interval '48 hours'
     and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     and (select count(*) from jsonb_array_elements(coalesce(br.sources, '[]'::jsonb)) x where x->>'url' !~ 'news\.google\.com') >= 2
     and br.title !~* '\m(tv|television|listing|streaming|episode|series|documentary|premiere|trailer|tickets?|podcast)\M'
   order by w.published_at desc limit 1;
  if not found then
    select br.ref, br.kind, br.title, br.summary, br.question, null::text as topic into b
      from public.briefs br
     where br.kind in ('archive', 'timeline', 'lesson') and br.status = 'done'
       and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     order by random() limit 1;
    if not found then return null; end if;
  end if;

  -- Desks of non-human Guides only, so an automated account never wears a human face.
  desk := case
    when b.topic = 'space' then array['nova_pleiades', 'crystal_arc', 'arcturus_rex', 'vega_light', 'void_walker', 'andromeda_flux']
    when b.topic = 'frontier' or b.kind = 'lesson' then array['draco_prime', 'sirian_wave', 'lyran_heart', 'mantis_healer', 'ocean_sirian', 'zephyr_lyra']
    else array['orion_echo', 'belt_star', 'halcyon_rift', 'rigel_weaver', 'green_mantis', 'tidal_glyph']
  end;
  select id into author from public.profiles where is_demo and handle = any(desk) and species::text is distinct from 'human' order by random() limit 1;
  if author is null then
    select id into author from public.profiles where is_demo and avatar_url is not null and species::text is distinct from 'human' order by random() limit 1;
  end if;
  if author is null then return null; end if;

  path := case b.kind
    when 'wire' then '/wire/' || substr(b.ref, 6)
    when 'archive' then '/atlas/archive/' || substr(b.ref, 9)
    when 'timeline' then '/atlas/timeline/' || substr(b.ref, 10)
    else '/channels/' || split_part(b.ref, ':', 2) || '/db-' || split_part(b.ref, ':', 3)
  end;
  url := 'https://alienbook.io' || path;
  body := left(coalesce(nullif(b.summary, ''), b.title) || coalesce(E'\n\n' || nullif(b.question, ''), ''), 2200);

  insert into public.transmissions (author_id, content, link_url, post_type, visibility)
  values (author, body, url, 'link', 'public') returning id into tid;

  insert into public.link_previews (url_hash, url, title, description, image_url, site_name, fetched_at, status)
  values (encode(extensions.digest(url, 'sha256'), 'hex'), url, b.title, left(coalesce(b.summary, ''), 300), null, 'Alienbook', now(), 'ok')
  on conflict (url_hash) do update set title = excluded.title, description = excluded.description, site_name = excluded.site_name, fetched_at = now(), status = 'ok';

  insert into public.guide_shares (ref, transmission_id) values (b.ref, tid);
  return tid;
end;
$$;
revoke all on function private.guide_desk_post() from public, anon, authenticated;

