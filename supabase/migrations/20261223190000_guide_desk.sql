-- Guide desk: new posts every day, written from Alienbook's own research.
-- Every two hours (05:23–21:23 UTC) one Guide shares a piece from the newsroom in the feed: the freshest Wire brief
-- of the last 48 hours that nobody has shared yet, otherwise an entry from the Record or a lesson from the Academy.
-- The post is our summary and the discussion question, with a card (our headline) that opens the full piece on
-- Alienbook. Nothing new is written here, so nothing is invented and there is no extra AI cost.
-- Guides are matched to the piece by desk (disclosure / sky & space / ancient records and learning).
-- The Wire is also refreshed on a schedule now, every 30 minutes, instead of only when someone opens the site.

create table if not exists public.guide_shares (
  ref text primary key,
  transmission_id uuid references public.transmissions(id) on delete set null,
  shared_at timestamptz not null default now()
);
alter table public.guide_shares enable row level security;
revoke all on public.guide_shares from anon, authenticated;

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
  select br.ref, br.kind, br.title, br.summary, br.question, w.topic into b
    from public.briefs br join public.wire_items w on w.id::text = substr(br.ref, 6)
   where br.kind = 'wire' and br.status = 'done' and br.headline_ours
     and br.updated_at > now() - interval '48 hours'
     and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
   order by w.published_at desc limit 1;
  if not found then
    select br.ref, br.kind, br.title, br.summary, br.question, null::text as topic into b
      from public.briefs br
     where br.kind in ('archive', 'timeline', 'lesson') and br.status = 'done'
       and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     order by random() limit 1;
    if not found then return null; end if;
  end if;

  desk := case
    when b.topic = 'space' then array['nova_pleiades', 'crystal_arc', 'arcturus_rex', 'vega_light', 'void_walker', 'andromeda_flux']
    when b.topic = 'frontier' or b.kind = 'lesson' then array['draco_prime', 'sirian_wave', 'lyran_heart', 'mantis_healer', 'ocean_sirian', 'zephyr_lyra']
    else array['earthwatcher', 'human_awakened', 'orion_echo', 'belt_star', 'halcyon_rift', 'rigel_weaver']
  end;
  select id into author from public.profiles where is_demo and handle = any(desk) order by random() limit 1;
  if author is null then
    select id into author from public.profiles where is_demo and avatar_url is not null order by random() limit 1;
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

select cron.unschedule('alienbook-guide-desk') where exists (select 1 from cron.job where jobname = 'alienbook-guide-desk');
select cron.schedule('alienbook-guide-desk', '23 5-21/2 * * *', $$ select private.guide_desk_post(); $$);

-- The Wire refreshes itself every 30 minutes (the function throttles to one fetch per 20 minutes and takes no input).
-- It is called with the public anon key, the same key the web app uses.
select cron.unschedule('alienbook-wire') where exists (select 1 from cron.job where jobname = 'alienbook-wire');
select cron.schedule('alienbook-wire', '11,41 * * * *', $$
  select net.http_post(
    url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/wire',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVia3BneWxweWtlamplc2Vya2V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI5MTM2NzksImV4cCI6MjA5ODQ4OTY3OX0.3O5NrSuX55eibwK8v2LG73sMTUIwFWugK7gf1fSRxTA"}'::jsonb,
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$$);

-- 2026-12-23 (applied as guide_desk_quality_gate): the desk shares a Wire brief only when it has at least two real
-- sources (Google News redirects do not count) and is not a TV, streaming or event listing; human-faced Guides are
-- no longer on any desk. See the live definition with \sf private.guide_desk_post.
