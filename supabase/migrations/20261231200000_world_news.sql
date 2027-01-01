-- News from the whole world, not only the sky.
-- 1. Four new sections of the Wire: AI, business, blockchain and everyday life.
-- 2. private.wire_gate: a story is taken once, and the new sections take at most six a day each, and never the same news twice.
-- 3. Two more official pages: Alien Business and Alien Daily. Alien Tech also covers AI.
-- 4. The desk posts 13 times a day instead of nine (nine news, two documents, two questions).
-- 5. Two communities: Work & Business, and AI & Technology.
-- 6. The bios of the official pages say who runs them: the Alienbook Team.
-- Rollback: supabase/rollback/20261231200000_world_news.down.sql

alter table public.wire_items drop constraint if exists wire_items_topic_check;
alter table public.wire_items add constraint wire_items_topic_check check (topic in ('disclosure', 'space', 'frontier', 'tech', 'ai', 'business', 'crypto', 'life'));

create table if not exists private.wire_seen (url text primary key, topic text not null, title text not null, at timestamptz not null default now());
create index if not exists wire_seen_topic on private.wire_seen (topic, at desc);
alter table private.wire_seen enable row level security;
revoke all on private.wire_seen from public, anon, authenticated;
insert into private.wire_seen (url, topic, title, at) select url, topic, title, fetched_at from public.wire_items on conflict (url) do nothing;

-- Stricter than same_story: at least three shared words, because it decides whether a story is written at all.
create or replace function private.same_event(_a text, _b text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((select count(*) from unnest(a) x where x = any (b)) >= greatest(3, ceil(0.5 * least(cardinality(a), cardinality(b)))), false)
    from (select private.headline_words(_a) a, private.headline_words(_b) b) h
$$;
revoke all on function private.same_event(text, text) from public, anon, authenticated;

create or replace function private.wire_gate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A story we already took, or took and dropped as off-topic, is not written a second time.
  if exists (select 1 from private.wire_seen s where s.url = new.url) then return null; end if;
  if new.topic in ('ai', 'business', 'crypto', 'life') then
    if (select count(*) from private.wire_seen s where s.topic = new.topic and s.at > now() - interval '24 hours') >= 6 then return null; end if;
  end if;
  -- The same news from another outlet: compared with what we took and with our own headlines, three days back.
  if exists (select 1 from private.wire_seen s where s.at > now() - interval '3 days' and private.same_event(s.title, new.title))
     or exists (select 1 from public.wire_items w where w.published_at > now() - interval '3 days' and private.same_event(w.title, new.title)) then return null; end if;
  insert into private.wire_seen (url, topic, title) values (new.url, new.topic, new.title) on conflict (url) do nothing;
  return new;
end;
$$;
revoke all on function private.wire_gate() from public, anon, authenticated;
drop trigger if exists wire_items_gate on public.wire_items;
create trigger wire_items_gate before insert on public.wire_items for each row execute function private.wire_gate();

-- The pages. No password and no identity, so nobody can sign in to these accounts.
insert into private.official_pages (handle, id, name, bio) values
  ('alienbusiness', 'a11e0000-0000-4000-8000-000000000006', 'Alien Business', 'Companies, work, the economy and blockchain, in plain words, with the sources. By the Alienbook Team.'),
  ('aliendaily', 'a11e0000-0000-4000-8000-000000000007', 'Alien Daily', 'Health, food, nature, travel and people doing good things, with the sources. By the Alienbook Team.')
on conflict (handle) do nothing;
update private.official_pages o set bio = v.bio from (values
  ('alienbook', 'The home page of the network. New things on Alienbook, and a question or a vote for everyone. By the Alienbook Team.'),
  ('aliennews', 'UFO and disclosure news from around the world, with the sources. By the Alienbook Team.'),
  ('alienresearch', 'Case files, original documents and ancient history, with the sources. By the Alienbook Team.'),
  ('alienspace', 'Space and the search for life, in plain words, with the sources. By the Alienbook Team.'),
  ('alientech', 'Artificial intelligence, robots, energy and chips: what is new and what really works. By the Alienbook Team.')) v(handle, bio)
 where o.handle = v.handle;

do $$ begin
  if exists (select 1 from public.profiles p join private.official_pages o on lower(p.handle) = o.handle and p.id <> o.id) then
    raise exception 'an official handle is already taken';
  end if;
end $$;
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

create or replace function private.page_of_story(_kind text, _topic text) returns text
language sql immutable set search_path = '' as $$
  select case when _kind <> 'wire' then 'alienresearch' when _topic = 'space' then 'alienspace' when _topic = 'frontier' then 'alienresearch'
              when _topic in ('tech', 'ai') then 'alientech' when _topic in ('business', 'crypto') then 'alienbusiness' when _topic = 'life' then 'aliendaily' else 'aliennews' end
$$;
revoke all on function private.page_of_story(text, text) from public, anon, authenticated;

-- The communities belong to whoever owns The Record (the site's owner). Where there is no such room (a fresh copy), none is made.
insert into public.communities (name, slug, description, topic, owner_id, visibility, cover_preset)
select v.name, v.slug, v.description, v.topic, c.owner_id, 'public', 'aurora'
  from public.communities c, (values
    ('Work & Business', 'work-business', 'What you do, what you are building, and what you learned the hard way. Ask, offer help, find people to work with.', 'work'),
    ('AI & Technology', 'ai-technology', 'AI, apps, robots, blockchain and the tools we use every day. What works, what does not, and what it means for us.', 'technology')) v(name, slug, description, topic)
 where c.slug = 'the-record' and not exists (select 1 from public.communities x where x.slug = v.slug);

create or replace function private.room_for(_ref text) returns uuid language sql stable set search_path = '' as $$
  select c.id from public.communities c where c.status = 'active' and c.slug = case
    when _ref like 'wire:%' then (select case w.topic when 'space' then 'sky-watch' when 'frontier' then 'ancient-records' when 'business' then 'work-business'
                                            when 'tech' then 'ai-technology' when 'ai' then 'ai-technology' when 'crypto' then 'ai-technology' when 'life' then null else 'the-record' end
                                    from public.wire_items w where w.id::text = substr(_ref, 6))
    when _ref like 'archive:%' or _ref like 'timeline:%' then 'the-record'
    when _ref like 'lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e04:%' then 'mind-practice'
    when _ref ~ '^lesson:4e1d2a10-7a2b-4c3d-9e4f-0a1b2c3d4e0[123]:' then 'ancient-records'
    when _ref ~ '^lesson:(420ba07a|6ddb3491|1174170f)-' then 'sky-watch'
    when _ref like 'note:q-%' then null
    when _ref like 'note:%' then 'ancient-records'
    else 'the-record' end
$$;

-- 13 posts a day between 05:23 and 21:23 UTC. The turn follows the hour, so a missed run never shifts the day.
create or replace function private.guide_desk_post() returns uuid
language sql security definer set search_path = '' as $$
  select private.official_post(case extract(hour from now() at time zone 'utc')::integer
    when 7 then 'document' when 16 then 'document' when 11 then 'question' when 20 then 'question' else 'news' end)
$$;
revoke all on function private.guide_desk_post() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from cron.job where jobname = 'alienbook-guide-desk') then
    perform cron.alter_job((select jobid from cron.job where jobname = 'alienbook-guide-desk'), schedule => '23 5,7,8,9,11,12,13,15,16,17,19,20,21 * * *');
  end if;
end $$;
