-- The Guide desk stopped posting on 2026-12-23 19:23 UTC. guide_desk_quality_gate (applied in production, never added to
-- this repository) compared the species enum with '': coalesce(species, '') raises "invalid input value for enum
-- species_type", so every scheduled run failed. This is that live definition with the species compared as text.
-- A Guide without a species counts as non-human, as intended there.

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

