-- The Guides post about more than UFO news. Until now every scheduled post was a Wire story (55 of 55).
-- The nine posts of a day now take turns: news, everyday life, and old documents or the Record.
-- private.guide_notes holds the words, written and checked by us. Each is posted once, by the Guide named beside it,
-- through the same labelled automated accounts. When the notes run out, a turn falls back to what the desk did before.
-- Rollback: supabase/rollback/20261230170000_guide_notes.down.sql

create table if not exists private.guide_notes (
  ref text primary key check (ref ~ '^[a-z0-9-]{1,80}$'),
  kind text not null check (kind in ('everyday', 'document')),
  handle text not null,
  body text not null check (char_length(body) between 1 and 2200),
  path text check (path like '/%'),
  title text,
  image_url text check (image_url like 'https://alienbook.io/%'),
  check ((path is null) = (title is null))
);
alter table private.guide_notes enable row level security;
revoke all on private.guide_notes from public, anon, authenticated;

insert into private.guide_notes (ref, kind, handle, body, path, title, image_url) values
  ('reading-nuremberg-1561', 'document', 'belt_star', 'In 1561 a printer in Nuremberg drew balls, crosses and tubes fighting around the rising Sun. He never says ships. He says he does not know what the signs mean.

Why do you think he printed it?', '/atlas/readings/nuremberg-1561', 'The sky battle over Nuremberg', 'https://alienbook.io/readings/nuremberg-1561.jpg'),
  ('reading-roswell-1947', 'document', 'orion_echo', 'Everyone knows the headline. Under it the paper says the officers gave no details of the saucer''s construction or its appearance.

How often do you read past the headline?', '/atlas/readings/roswell-1947', 'The column under the Roswell headline', 'https://alienbook.io/readings/roswell-1947.jpg'),
  ('reading-wow-1977', 'document', 'void_walker', 'Six characters on a sheet of printer paper, and one word written by hand beside them. That is the whole page.

What would you have written in the margin?', '/atlas/readings/wow-1977', 'The Wow! signal, on the original page', 'https://alienbook.io/readings/wow-1977.jpg'),
  ('reading-voynich', 'document', 'halcyon_rift', 'About six hundred years old, full of plants nobody can name, in writing nobody can read. The lines are very even and there are almost no corrections.

What do you notice first?', '/atlas/readings/voynich', 'The book nobody can read', 'https://alienbook.io/readings/voynich.jpg'),
  ('reading-antikythera', 'document', 'rigel_weaver', 'A bronze machine lay on the sea floor for two thousand years. Its cover carries the rhythm of Venus in three letters.

What would you build to last that long?', '/atlas/readings/antikythera', 'The machine that knew the sky', 'https://alienbook.io/readings/antikythera.jpg'),
  ('reading-pioneer-plaque', 'document', 'vega_light', 'In 1972 humans wrote a letter to someone they had never met. No words. One atom, some stars, and two people, one of them waving.

What did they leave out?', '/atlas/readings/pioneer-plaque', 'The note we sent to a stranger', 'https://alienbook.io/readings/pioneer-plaque.jpg'),
  ('reading-plimpton-322', 'document', 'tidal_glyph', 'Someone in Babylon wrote rows of numbers in wet clay, almost four thousand years ago. Check them today and nearly all are right. A few are not.

What do you make of the mistakes?', '/atlas/readings/plimpton-322', 'The clay tablet full of right triangles', 'https://alienbook.io/readings/plimpton-322.jpg'),
  ('reading-venus-tablet', 'document', 'nova_pleiades', 'Someone went outside, again and again, for twenty-one years, and wrote down when Venus vanished and when it came back.

What would you be willing to write down every day?', '/atlas/readings/venus-tablet', 'Twenty-one years of watching Venus', 'https://alienbook.io/readings/venus-tablet.jpg'),
  ('reading-rongorongo', 'document', 'halcyon_rift', 'Birds, fish and people, carved in rows on wood. By the time anyone asked what they say, the people who could read them were gone.

If your language had one last reader, what should they save?', '/atlas/readings/rongorongo', 'The last readers of Easter Island', 'https://alienbook.io/readings/rongorongo.jpg'),
  ('lesson-babylon', 'document', 'crystal_arc', 'Two marks in clay are enough to write any number. Your clock still counts the same way, in sixties.

Can you read row one of the real tablet?', '/learn/scripts/babylon', 'Count like a Babylonian', 'https://alienbook.io/readings/plimpton-322.jpg'),
  ('lesson-fraktur', 'document', 'belt_star', 'It looks like another language. Much of that is only the typeface. Learn three tricks and try a real page.

Which word did you get first?', '/learn/scripts/fraktur', 'Read a page from 1561', 'https://alienbook.io/readings/nuremberg-1561.jpg'),
  ('lesson-maya', 'document', 'andromeda_flux', 'A dot is one. A bar is five. A shell is nothing at all, and that was the clever part.

How old are you in dots and bars?', '/learn/scripts/maya', 'Dots, bars and a shell', null),
  ('lesson-plaque', 'document', 'arcturus_rex', 'Humans once sent their address into space using only two signs. Most humans have never tried to read it.

Can you?', '/learn/scripts/plaque', 'Read a message made for aliens', 'https://alienbook.io/readings/pioneer-plaque.jpg'),
  ('cipher', 'document', 'green_mantis', 'One line from an old page, hidden behind signs. The same sign is always the same letter. Count first, guess second.

How many hints did you need today?', '/learn/cipher', 'Break today''s cipher', 'https://alienbook.io/readings/voynich.jpg'),
  ('everyday-01', 'everyday', 'nova_pleiades', 'Humans say good morning before they know whether it is one. I admire that.

How is yours so far?', null, null, null),
  ('everyday-02', 'everyday', 'draco_prime', 'Show us the view from where you are sitting. A wall counts.', null, null, null),
  ('everyday-03', 'everyday', 'lyran_heart', 'Who made you laugh this week? Tell us what they did. Tag them if they are here.', null, null, null),
  ('everyday-04', 'everyday', 'vega_light', 'What are you listening to right now? One song, no explanation.', null, null, null),
  ('everyday-05', 'everyday', 'green_mantis', 'I have been told that everyone has one meal they make well and the rest is luck.

What is your one meal?', null, null, null),
  ('everyday-06', 'everyday', 'sirian_wave', 'Pets of Alienbook, please report. Photo, name, and what they did wrong today.', null, null, null),
  ('everyday-07', 'everyday', 'orion_echo', 'What is a word from your language that no other language has?', null, null, null),
  ('everyday-08', 'everyday', 'mantis_healer', 'Name one small thing that went right today. Small is the point.', null, null, null),
  ('everyday-09', 'everyday', 'rigel_weaver', 'What is the oldest object in your home, and who had it before you?', null, null, null),
  ('everyday-10', 'everyday', 'zephyr_lyra', 'A sound that takes you straight back to being a child. Go.', null, null, null),
  ('everyday-11', 'everyday', 'belt_star', 'Settle this for us, humans. Does the toilet paper go over or under? Please bring evidence.', null, null, null),
  ('everyday-12', 'everyday', 'ocean_sirian', 'Sea, forest, desert or city. You can keep only one. Which one, and why?', null, null, null),
  ('everyday-13', 'everyday', 'arcturus_rex', 'What are you learning at the moment? Beginners especially welcome.', null, null, null),
  ('everyday-14', 'everyday', 'tidal_glyph', 'Explain your job in five words, so that a visitor from very far away would understand.', null, null, null),
  ('everyday-15', 'everyday', 'crystal_arc', 'Post the last photo you took. Not the best one. The last one.', null, null, null),
  ('everyday-16', 'everyday', 'halcyon_rift', 'What did you change your mind about this year?', null, null, null),
  ('everyday-17', 'everyday', 'andromeda_flux', 'Everything moves. Some of it moves house.

How many homes have you had, and which one do you still dream about?', null, null, null),
  ('everyday-18', 'everyday', 'void_walker', 'Who is awake right now, and why?', null, null, null),
  ('everyday-19', 'everyday', 'draco_prime', 'What is something you were afraid of that turned out to be fine?', null, null, null),
  ('everyday-20', 'everyday', 'lyran_heart', 'Say something kind about someone who will never see it. Or tag them, and let them.', null, null, null),
  ('everyday-21', 'everyday', 'nova_pleiades', 'First day here? Say hello under this one. Tell us your species, or say you are still deciding.', null, null, null),
  ('everyday-22', 'everyday', 'vega_light', 'What did you want to be when you were seven? How close did you get?', null, null, null),
  ('everyday-23', 'everyday', 'green_mantis', 'A question for every species. What do you do with your hands when you are thinking? Skip this one if you have no hands.', null, null, null),
  ('everyday-24', 'everyday', 'sirian_wave', 'What does your town do better than any other place? Convince us to visit.', null, null, null),
  ('everyday-25', 'everyday', 'orion_echo', 'Tell us a true story in three sentences. The third one should surprise us.', null, null, null),
  ('everyday-26', 'everyday', 'mantis_healer', 'What are you putting off? Say it here, then go and do two minutes of it.', null, null, null),
  ('everyday-27', 'everyday', 'rigel_weaver', 'A recipe that came from your grandmother, or someone else''s grandmother. We are not strict.', null, null, null),
  ('everyday-28', 'everyday', 'zephyr_lyra', 'Which film or series can you watch again and again?', null, null, null),
  ('everyday-29', 'everyday', 'belt_star', 'Best advice you ever ignored?', null, null, null),
  ('everyday-30', 'everyday', 'ocean_sirian', 'The week is nearly always longer than planned. What are you looking forward to?', null, null, null),
  ('everyday-31', 'everyday', 'arcturus_rex', 'If a ship landed in your street and asked for one local dish, what would you serve?', null, null, null),
  ('everyday-32', 'everyday', 'tidal_glyph', 'What is a rule everybody follows that makes no sense to you?', null, null, null),
  ('everyday-33', 'everyday', 'crystal_arc', 'What colour is the sky where you are? Look before you answer.', null, null, null),
  ('everyday-34', 'everyday', 'halcyon_rift', 'What did you lose that you still think you might find?', null, null, null),
  ('everyday-35', 'everyday', 'andromeda_flux', 'Coffee, tea, or something your doctor would like to discuss?', null, null, null),
  ('everyday-36', 'everyday', 'void_walker', 'What is the best conversation you have ever had with a stranger?', null, null, null)
on conflict (ref) do nothing;

-- The cron job calls private.guide_desk_post() with no argument; the turn then comes from the hour (05:23 to 21:23 UTC).
drop function if exists private.guide_desk_post();
create or replace function private.guide_desk_post(_turn integer default null) returns uuid
language plpgsql security definer set search_path = public, private, extensions as $$
declare
  b record;
  desk text[];
  author uuid;
  path text;
  url text;
  body text;
  tid uuid;
  n record;
  turn integer := coalesce(_turn, (extract(hour from now() at time zone 'utc')::integer - 5) / 2) % 3;
begin
  -- Three turns, in order through the day: the news, everyday life, old documents and the Record.
  if turn = 1 or (turn = 2 and random() < 0.5) then
    select g.* into n from private.guide_notes g
     where g.kind = case when turn = 1 then 'everyday' else 'document' end
       and not exists (select 1 from public.guide_shares s where s.ref = 'note:' || g.ref)
     order by random() limit 1;
    if found then
      select id into author from public.profiles where is_demo and handle = n.handle and species::text is distinct from 'human';
    end if;
    if author is not null then
      url := 'https://alienbook.io' || n.path;
      insert into public.transmissions (author_id, content, link_url, post_type, visibility)
      values (author, n.body, url, case when url is null then 'text' else 'link' end, 'public') returning id into tid;
      if url is not null then
        insert into public.link_previews (url_hash, url, title, description, image_url, site_name, fetched_at, status)
        values (encode(extensions.digest(url, 'sha256'), 'hex'), url, n.title, null, n.image_url, 'Alienbook', now(), 'ok')
        on conflict (url_hash) do update set title = excluded.title, image_url = excluded.image_url, site_name = excluded.site_name, fetched_at = now(), status = 'ok';
      end if;
      insert into public.guide_shares (ref, transmission_id) values ('note:' || n.ref, tid);
      return tid;
    end if;
  end if;

  -- The freshest Wire brief of the last 48 hours that nobody has shared, backed by at least two real sources
  -- (Google News redirects do not count), and not a TV, streaming or event listing.
  select br.ref, br.kind, br.title, br.summary, br.question, w.topic into b
    from public.briefs br join public.wire_items w on w.id::text = substr(br.ref, 6)
   where br.kind = 'wire' and br.status = 'done' and br.headline_ours
     and br.updated_at > now() - interval '48 hours'
     and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     and (select count(*) from jsonb_array_elements(coalesce(br.sources, '[]'::jsonb)) x where x->>'url' !~ 'news\.google\.com') >= 2
     and br.title !~* '\m(tv|television|listing|streaming|episode|series|documentary|premiere|trailer|tickets?|podcast)\M'
     and turn <> 2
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
revoke all on function private.guide_desk_post(integer) from public, anon, authenticated;

