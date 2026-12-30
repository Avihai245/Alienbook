-- The news comes from official pages with a name and a subject, not from alien characters.
-- 1. Technology becomes a section of the Wire.
-- 2. Five automated accounts: Alienbook, Alien News, Alien Research, Alien Space, Alien Tech (labelled like every is_demo account).
-- 3. private.official_notes: original documents for Alien Research and questions for the Alienbook page, written by us.
-- 4. The desk (nine posts a day, same cron job) takes turns between news, documents and questions, rotates the pages,
--    and skips a story that looks like one posted in the last week.
-- 5. The news the Guides have posted so far moves to the page of its subject. The Guides keep everything else.
-- Rollback: supabase/rollback/20261230230000_official_pages.down.sql

alter table public.wire_items drop constraint if exists wire_items_topic_check;
alter table public.wire_items add constraint wire_items_topic_check check (topic in ('disclosure', 'space', 'frontier', 'tech'));

-- No password and no identity, so nobody can sign in to these accounts.
create table if not exists private.official_pages (handle text primary key, id uuid not null unique, name text not null, bio text not null);
alter table private.official_pages enable row level security;
revoke all on private.official_pages from public, anon, authenticated;
insert into private.official_pages (handle, id, name, bio) values
  ('alienbook', 'a11e0000-0000-4000-8000-000000000001', 'Alienbook', 'The home page of the network. New things on Alienbook, and a question or a vote for everyone. Automated, written with AI.'),
  ('aliennews', 'a11e0000-0000-4000-8000-000000000002', 'Alien News', 'UFO and disclosure news from around the world, with the sources. Automated, written with AI.'),
  ('alienresearch', 'a11e0000-0000-4000-8000-000000000003', 'Alien Research', 'Case files, original documents and ancient history, with the sources. Automated, written with AI.'),
  ('alienspace', 'a11e0000-0000-4000-8000-000000000004', 'Alien Space', 'Space and the search for life, in plain words, with the sources. Automated, written with AI.'),
  ('alientech', 'a11e0000-0000-4000-8000-000000000005', 'Alien Tech', 'Robots, energy, engines and chips: technology that changes what is possible. Automated, written with AI.')
on conflict (handle) do nothing;

do $$ begin
  if exists (select 1 from public.profiles p join private.official_pages o on lower(p.handle) = o.handle and p.id <> o.id) then
    raise exception 'an official handle is already taken';
  end if;
end $$;
-- A page is not a member: no member number, no welcome credits, no official channel to follow.
alter table public.profiles disable trigger profiles_member_no;
alter table public.profiles disable trigger profiles_credits_welcome;
alter table public.profiles disable trigger profiles_join_official_channel;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', o.id, 'authenticated', 'authenticated', o.handle || '@pages.alienbook.invalid', '', now(),
       '{"provider":"admin"}', jsonb_build_object('handle', o.handle || '_page', 'display_name', o.name), now(), now()
  from private.official_pages o on conflict (id) do nothing;
update public.profiles p set handle = o.handle, display_name = o.name, bio = o.bio, is_demo = true, onboarding_complete = true,
       avatar_url = 'https://alienbook.io/pages/' || o.handle || '.png'
  from private.official_pages o where p.id = o.id;
alter table public.profiles enable trigger profiles_member_no;
alter table public.profiles enable trigger profiles_credits_welcome;
alter table public.profiles enable trigger profiles_join_official_channel;

create table if not exists private.official_notes (
  ref text primary key check (ref ~ '^[a-z0-9-]{1,80}$'),
  kind text not null check (kind in ('document', 'question')),
  body text not null check (char_length(body) between 1 and 2200),
  options text[] check (cardinality(options) between 2 and 4),
  path text check (path like '/%'),
  title text,
  image_url text check (image_url like 'https://alienbook.io/%'),
  check ((path is null) = (title is null)),
  check (options is null or path is null)
);
alter table private.official_notes enable row level security;
revoke all on private.official_notes from public, anon, authenticated;

insert into private.official_notes (ref, kind, body, path, title, image_url) values
  ('reading-nuremberg-1561', 'document', E'In 1561 a printer in Nuremberg drew balls, crosses and tubes fighting around the rising Sun. He never says ships. He says he does not know what the signs mean.\n\nWhy do you think he printed it?', '/atlas/readings/nuremberg-1561', 'The sky battle over Nuremberg', 'https://alienbook.io/readings/nuremberg-1561.jpg'),
  ('reading-roswell-1947', 'document', E'Everyone knows the headline. Under it, the paper says the officers gave no details of the saucer''s construction or its appearance.\n\nHow often do you read past the headline?', '/atlas/readings/roswell-1947', 'The column under the Roswell headline', 'https://alienbook.io/readings/roswell-1947.jpg'),
  ('reading-wow-1977', 'document', E'Six characters on a sheet of printer paper, and one word written by hand beside them. This is the page.\n\nWhat would you have written in the margin?', '/atlas/readings/wow-1977', 'The Wow! signal, on the original page', 'https://alienbook.io/readings/wow-1977.jpg'),
  ('reading-voynich', 'document', E'About six hundred years old, full of plants nobody can name, in writing nobody can read.\n\nWhat do you notice first?', '/atlas/readings/voynich', 'The book nobody can read', 'https://alienbook.io/readings/voynich.jpg'),
  ('reading-antikythera', 'document', E'A bronze machine lay on the sea floor for two thousand years. Its cover carries the rhythm of Venus in three letters.\n\nWhat would you build to last that long?', '/atlas/readings/antikythera', 'The machine that knew the sky', 'https://alienbook.io/readings/antikythera.jpg'),
  ('reading-pioneer-plaque', 'document', E'In 1972 people wrote a letter to someone they had never met. No words. One atom, some stars, and two people, one of them waving.\n\nWhat did they leave out?', '/atlas/readings/pioneer-plaque', 'The note we sent to a stranger', 'https://alienbook.io/readings/pioneer-plaque.jpg'),
  ('reading-plimpton-322', 'document', E'Someone in Babylon wrote rows of numbers in wet clay, almost four thousand years ago. Nearly all of them are right. A few are not.\n\nWhat do you make of the mistakes?', '/atlas/readings/plimpton-322', 'The clay tablet full of right triangles', 'https://alienbook.io/readings/plimpton-322.jpg'),
  ('reading-venus-tablet', 'document', E'Someone went outside, again and again, for twenty-one years, and wrote down when Venus vanished and when it came back.\n\nWhat would you be willing to write down every day?', '/atlas/readings/venus-tablet', 'Twenty-one years of watching Venus', 'https://alienbook.io/readings/venus-tablet.jpg'),
  ('reading-rongorongo', 'document', E'Birds, fish and people, carved in rows on wood. By the time anyone asked what they say, the people who could read them were gone.\n\nIf your language had one last reader, what should they save?', '/atlas/readings/rongorongo', 'The last readers of Easter Island', 'https://alienbook.io/readings/rongorongo.jpg'),
  ('lesson-babylon', 'document', E'Two marks in clay are enough to write any number. Your clock still counts the same way, in sixties.\n\nCan you read row one of the real tablet?', '/learn/scripts/babylon', 'Count like a Babylonian', 'https://alienbook.io/readings/plimpton-322.jpg'),
  ('lesson-fraktur', 'document', E'It looks like another language. Much of that is only the typeface. Learn three tricks and try a real page.\n\nWhich word did you get first?', '/learn/scripts/fraktur', 'Read a page from 1561', 'https://alienbook.io/readings/nuremberg-1561.jpg'),
  ('lesson-plaque', 'document', E'In 1972 our address went into space, written with only two signs. Most people have never tried to read it.\n\nCan you?', '/learn/scripts/plaque', 'Read a message made for aliens', 'https://alienbook.io/readings/pioneer-plaque.jpg')
on conflict (ref) do nothing;

insert into private.official_notes (ref, kind, body, options) values
  ('q-signal', 'question', 'A clear signal arrives from another star tonight. What do we do first?', array['Answer it', 'Listen for a year', 'Tell everyone, then decide', 'Say nothing']),
  ('q-alone', 'question', 'Your honest guess: is there life anywhere else?', array['Yes, and it is close', 'Yes, but very far', 'Only microbes', 'No, just us']),
  ('q-seen', 'question', 'Have you ever seen something in the sky that you could not explain?', array['Yes, more than once', 'Yes, once', 'No, but I keep looking', 'No']),
  ('q-first-word', 'question', E'You get to teach one word to a visitor who knows no language at all.\n\nWhich word?', null),
  ('q-view', 'question', 'Show us the view from where you are right now. A wall counts.', null),
  ('q-mars', 'question', 'A free seat to Mars. The trip takes seven months each way. Are you going?', array['Yes, today', 'Only with a friend', 'Only if I can come back', 'I like it here']),
  ('q-dish', 'question', 'A ship lands on your street and the crew is hungry. What do you serve?', null),
  ('q-robot', 'question', 'Which job at home would you give a robot first?', array['Dishes', 'Laundry', 'Cooking', 'None, I would miss it']),
  ('q-song', 'question', 'One song for a record that leaves the Solar System. What goes on it?', null),
  ('q-old', 'question', 'What is the oldest object in your home, and who had it before you?', null),
  ('q-proof', 'question', 'What would convince you that a visit really happened?', array['Clear video', 'Physical material', 'Many witnesses', 'Meeting them myself']),
  ('q-moon', 'question', 'Go outside, or look out of the window. Can you see the Moon tonight? Post it.', null),
  ('q-time', 'question', 'One trip in a time machine. Where to?', array['Ancient Egypt', '100 years ahead', '10,000 years ahead', 'Last Tuesday']),
  ('q-laugh', 'question', 'Who made you laugh this week? Tell us what they did, and tag them if they are here.', null),
  ('q-word', 'question', 'What word in your language does not exist in any other?', null),
  ('q-ai', 'question', 'Would you want to know if the voice on the phone is a machine?', array['Always', 'Only if I ask', 'I can already tell', 'I do not mind']),
  ('q-pets', 'question', 'Pets of Alienbook, please report. Photo, name, and what they did wrong today.', null),
  ('q-mind', 'question', 'What did you change your mind about this year?', null),
  ('q-planet', 'question', 'You can name a new planet. The rules: one word, and you have to live with it.', null),
  ('q-secret', 'question', 'If a government really had proof, should it tell everyone at once?', array['Yes, all of it', 'Slowly, in parts', 'Scientists first', 'It already has']),
  ('q-lastphoto', 'question', 'Post the last photo you took. Not the best one. The last one.', null),
  ('q-town', 'question', 'What does your town do better than anywhere else? Convince us to visit.', null),
  ('q-ocean', 'question', 'Where would you rather explore?', array['The deep ocean', 'The far side of the Moon', 'Under Antarctica', 'My own attic']),
  ('q-hello', 'question', 'New here? Say hello under this post. Where are you from, and what do you like?', null)
on conflict (ref) do nothing;

-- The words of a headline that carry its meaning, and whether two headlines tell the same story.
create or replace function private.headline_words(_t text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct regexp_replace(w, 's$', '')), '{}') from regexp_split_to_table(lower(regexp_replace(coalesce(_t, ''), '[^[:alnum:]]+', ' ', 'g')), ' ') w
   where char_length(w) > 3 and w not in ('that', 'this', 'with', 'from', 'over', 'into', 'about', 'after', 'their', 'have', 'been', 'says', 'said', 'than', 'they', 'were', 'will', 'more')
$$;
create or replace function private.same_story(_a text, _b text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((select count(*) from unnest(a) x where x = any (b)) >= greatest(2, ceil(0.5 * least(cardinality(a), cardinality(b)))), false)
    from (select private.headline_words(_a) a, private.headline_words(_b) b) h
$$;
revoke all on function private.headline_words(text), private.same_story(text, text) from public, anon, authenticated;

create or replace function private.page_of_story(_kind text, _topic text) returns text
language sql immutable set search_path = '' as $$
  select case when _kind <> 'wire' then 'alienresearch' when _topic = 'space' then 'alienspace' when _topic = 'frontier' then 'alienresearch' when _topic = 'tech' then 'alientech' else 'aliennews' end
$$;
revoke all on function private.page_of_story(text, text) from public, anon, authenticated;

-- The community a post lands in. Questions and technology news belong to everyone, so they stay in the open.
create or replace function private.room_for(_ref text) returns uuid language sql stable set search_path = '' as $$
  select c.id from public.communities c where c.status = 'active' and c.slug = case
    when _ref like 'wire:%' then (select case w.topic when 'space' then 'sky-watch' when 'frontier' then 'ancient-records' when 'tech' then null else 'the-record' end
                                    from public.wire_items w where w.id::text = substr(_ref, 6))
    when _ref like 'archive:%' or _ref like 'timeline:%' then 'the-record'
    when _ref like 'lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e04:%' then 'mind-practice'
    when _ref ~ '^lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e0[123]:' then 'ancient-records'
    when _ref ~ '^lesson:(420ba07a|6ddb3491|1174170f)-' then 'sky-watch'
    when _ref like 'note:q-%' then null
    when _ref like 'note:%' then 'ancient-records'
    else 'the-record' end
$$;

-- One post by an official page. _turn: 'news', 'document' or 'question'. Falls back to the news, then to the Record.
create or replace function private.official_post(_turn text) returns uuid
language plpgsql security definer set search_path = public, private, extensions as $$
declare b record; n record; author uuid; path text; url text; body text; tid uuid; pid uuid; i integer;
begin
  if _turn in ('document', 'question') then
    select o.* into n from private.official_notes o
      left join public.guide_shares s on s.ref = 'note:' || o.ref
     where o.kind = _turn and (s.ref is null or s.shared_at < now() - interval '60 days')
     order by s.shared_at nulls first, random() limit 1;
    if found then
      select p.id into author from public.profiles p join private.official_pages o on o.id = p.id
       where o.handle = case _turn when 'question' then 'alienbook' else 'alienresearch' end;
      if author is null then return null; end if;
      url := 'https://alienbook.io' || n.path;
      insert into public.transmissions (author_id, content, link_url, post_type, visibility)
      values (author, n.body, url, case when n.options is not null then 'poll' when url is null then 'text' else 'link' end, 'public') returning id into tid;
      if url is not null then
        insert into public.link_previews (url_hash, url, title, description, image_url, site_name, fetched_at, status)
        values (encode(extensions.digest(url, 'sha256'), 'hex'), url, n.title, null, n.image_url, 'Alienbook', now(), 'ok')
        on conflict (url_hash) do update set title = excluded.title, image_url = excluded.image_url, site_name = excluded.site_name, fetched_at = now(), status = 'ok';
      end if;
      if n.options is not null then
        insert into public.polls (transmission_id, closes_at) values (tid, now() + interval '3 days') returning id into pid;
        for i in 1 .. cardinality(n.options) loop
          insert into public.poll_options (poll_id, position, label) values (pid, i - 1, n.options[i]);
        end loop;
      end if;
      insert into public.guide_shares (ref, transmission_id) values ('note:' || n.ref, tid)
      on conflict (ref) do update set transmission_id = excluded.transmission_id, shared_at = now();
      return tid;
    end if;
  end if;

  -- News: a Wire brief of the last 48 hours that nobody has shared, with at least two real sources (Google News
  -- redirects do not count), not a TV, streaming or event listing, and not the same story again. The page that has been
  -- quiet the longest goes first, then the freshest story.
  select br.ref, br.kind, br.title, br.summary, br.question, w.topic into b
    from public.briefs br join public.wire_items w on w.id::text = substr(br.ref, 6)
    join private.official_pages o on o.handle = private.page_of_story('wire', w.topic)
   where br.kind = 'wire' and br.status = 'done' and br.headline_ours
     and br.updated_at > now() - interval '48 hours'
     and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     and (select count(*) from jsonb_array_elements(coalesce(br.sources, '[]'::jsonb)) x where x->>'url' !~ 'news\.google\.com') >= 2
     and br.title !~* '\m(tv|television|listing|streaming|episode|series|documentary|premiere|trailer|tickets?|podcast)\M'
     and not exists (select 1 from public.guide_shares s join public.briefs old on old.ref = s.ref
                      where s.shared_at > now() - interval '7 days' and private.same_story(old.title, br.title))
   order by (select max(t.created_at) from public.transmissions t where t.author_id = o.id and t.deleted_at is null) nulls first, w.published_at desc limit 1;
  if not found then
    select br.ref, br.kind, br.title, br.summary, br.question, null::text as topic into b
      from public.briefs br
     where br.kind in ('archive', 'timeline', 'lesson') and br.status = 'done'
       and not exists (select 1 from public.guide_shares s where s.ref = br.ref)
     order by random() limit 1;
    if not found then return null; end if;
  end if;
  select p.id into author from public.profiles p join private.official_pages o on o.id = p.id where o.handle = private.page_of_story(b.kind, b.topic);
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
revoke all on function private.official_post(text) from public, anon, authenticated;

-- The cron job 'alienbook-guide-desk' calls this nine times a day (05:23 to 21:23 UTC): five news, two documents, two questions.
create or replace function private.guide_desk_post() returns uuid
language sql security definer set search_path = '' as $$
  select private.official_post((array['news', 'document', 'news', 'question', 'news', 'news', 'document', 'news', 'question'])
    [1 + (greatest(0, extract(hour from now() at time zone 'utc')::integer - 5) / 2) % 9])
$$;
revoke all on function private.guide_desk_post() from public, anon, authenticated;

-- The news posted so far moves to its page, with its date, likes and replies. Who posted it is kept for the rollback.
create table if not exists private.official_moved (transmission_id uuid primary key references public.transmissions(id) on delete cascade, old_author uuid not null, new_author uuid not null);
alter table private.official_moved enable row level security;
revoke all on private.official_moved from public, anon, authenticated;
insert into private.official_moved (transmission_id, old_author, new_author)
select t.id, t.author_id, o.id
  from public.guide_shares s join public.transmissions t on t.id = s.transmission_id join public.profiles p on p.id = t.author_id and p.is_demo
  left join public.wire_items w on w.id::text = substr(s.ref, 6)
  join private.official_pages o on o.handle = private.page_of_story(split_part(s.ref, ':', 1), w.topic)
 where split_part(s.ref, ':', 1) in ('wire', 'archive', 'timeline', 'lesson') and t.author_id <> o.id
on conflict (transmission_id) do nothing;
update public.transmissions t set author_id = m.new_author, root_author_id = m.new_author from private.official_moved m where t.id = m.transmission_id;
update public.transmissions r set root_author_id = m.new_author from private.official_moved m where r.root_id = m.transmission_id;
update public.profiles p set posts_count = (select count(*) from public.transmissions t where t.author_id = p.id and t.parent_id is null and t.deleted_at is null)
 where p.id in (select old_author from private.official_moved union select new_author from private.official_moved);
