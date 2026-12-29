-- The knowledge layer (council seat 3; approved by the owner on 23 Dec 2026). Additive only.
-- 1. Topics: one page per subject, linked to every brief about it (auto-linked by a pattern, kept up to date).
-- 2. The daily edition: "The Daily Brief, No. n", built every morning at 04:30 UTC from the newsroom's own work.
-- 3. Claim status on briefs (documented / reported / claimed / disputed) and a short claim check.
-- 4. Saved articles: members save Wire, Record and lesson pieces, not only posts.

-- 1. Topics ─────────────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.topics (
  slug text primary key check (slug ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(title) between 2 and 80),
  kind text not null default 'subject' check (kind in ('subject', 'program', 'case', 'place', 'lineage', 'practice')),
  lead text check (lead is null or char_length(lead) <= 600),
  pattern text not null,
  position int not null default 100,
  created_at timestamptz not null default now()
);
create table if not exists public.topic_links (
  topic text not null references public.topics(slug) on delete cascade,
  ref text not null references public.briefs(ref) on delete cascade,
  primary key (topic, ref)
);
create index if not exists topic_links_ref on public.topic_links (ref);
alter table public.topics enable row level security;
alter table public.topic_links enable row level security;
drop policy if exists topics_read on public.topics;
create policy topics_read on public.topics for select to anon, authenticated using (true);
drop policy if exists topic_links_read on public.topic_links;
create policy topic_links_read on public.topic_links for select to anon, authenticated using (true);

insert into public.topics (slug, title, kind, lead, pattern, position) values
  ('aaro', 'AARO', 'program', 'The Pentagon''s All-domain Anomaly Resolution Office, set up in 2022 to collect and resolve UAP reports across the US government.', '\m(AARO|All-domain Anomaly Resolution)\M', 10),
  ('pentagon-ufo-files', 'Pentagon UAP files', 'program', 'Records, videos and case files released by the US Department of Defense about unidentified anomalous phenomena.', '(Pentagon|Department of Defense|\mDoD\M).{0,60}(UFO|UAP|files|videos|case)|(UFO|UAP).{0,60}Pentagon', 11),
  ('congress-hearings', 'Congressional hearings', 'program', 'Hearings and legislation in the US Congress on UAP, from the 2022 House hearing to the disclosure amendments.', '(hearing|Congress|Senate|House Oversight|testif|Schumer|UAP Disclosure Act)', 12),
  ('project-blue-book', 'Project Blue Book', 'program', 'The US Air Force study of UFO reports from 1952 to 1969: 12,618 reports, 701 left unidentified.', '(Blue Book|Project Sign|Project Grudge|Condon)', 13),
  ('nimitz-tic-tac', 'Nimitz and the Tic Tac', 'case', 'The 2004 encounters by US Navy pilots from the USS Nimitz off California, and the video later released by the Pentagon.', '(Nimitz|Tic Tac|Fravor)', 20),
  ('roswell', 'Roswell', 'case', 'The 1947 debris recovered near Roswell, New Mexico, the Air Force explanations, and the decades of claims since.', '\mRoswell\M', 21),
  ('malmstrom', 'Malmstrom 1967', 'case', 'The March 1967 missile shutdowns at Malmstrom Air Force Base, Montana, and the later testimony about lights overhead.', '\mMalmstrom\M', 22),
  ('grusch', 'David Grusch', 'case', 'The former intelligence officer whose 2023 whistleblower claims about crash retrieval programs led to a congressional hearing.', '\mGrusch\M', 23),
  ('pilot-reports', 'Pilot reports', 'subject', 'Sightings reported by military and commercial pilots, the most closely studied class of UAP reports.', '\m(pilot|pilots|cockpit|airliner)\M', 30),
  ('international', 'UAP around the world', 'subject', 'Official UAP work outside the United States: GEIPAN in France, Brazil, Chile, Japan, Australia and others.', '(GEIPAN|France|French|Brazil|Chile|Japan|Australia|Mexico|Canada|Britain|British|\mUK\M)', 31),
  ('technosignatures', 'Technosignatures and SETI', 'subject', 'The scientific search for signs of technology elsewhere: radio searches, laser pulses and odd stars.', '(SETI|technosignature|Breakthrough Listen|radio signal)', 40),
  ('exoplanets', 'Exoplanets and life', 'subject', 'Worlds around other stars and the search for signs of life in their atmospheres.', '(exoplanet|biosignature|habitable|signs of life|planet around)', 41),
  ('interstellar-objects', 'Interstellar visitors', 'subject', 'Objects that come from outside the solar system, from ''Oumuamua to 3I/ATLAS, and the debate over what they are.', '(interstellar|Oumuamua|3I/ATLAS|Borisov)', 42),
  ('meteors-fireballs', 'Meteors and fireballs', 'subject', 'Bright meteors, fireballs and meteor showers: often reported as UFOs, usually identified.', '(meteor|fireball|bolide|Geminid|Perseid)', 43),
  ('webb', 'The Webb telescope', 'subject', 'What the James Webb Space Telescope is finding, from the first galaxies to planetary atmospheres.', '(Webb|JWST)', 44),
  ('sumer', 'Sumer and Mesopotamia', 'place', 'The first cities, cuneiform writing and the sky gods of ancient Mesopotamia.', '(Sumer|Mesopotamia|cuneiform|Babylon|Anunnaki|Enki|Enlil)', 50),
  ('egypt', 'Ancient Egypt', 'place', 'Pyramids, tombs, texts and the astronomy of the Nile civilisation.', '(Egypt|pharaoh|pyramid|Giza|Saqqara|Ramses|Rameses|Luxor)', 51),
  ('gobekli-tepe', 'Göbekli Tepe', 'place', 'The 11,000-year-old stone enclosures in Turkey that rewrote the story of early monuments.', '(Göbekli|Gobekli|Karahan)', 52),
  ('archaeoastronomy', 'Ancient astronomy', 'subject', 'How ancient cultures watched and recorded the sky, and built it into their monuments.', '(archaeoastronom|ancient astronom|solstice alignment|star map)', 53),
  ('pleiadian', 'Pleiadians', 'lineage', 'The Pleiadian lineage in contact and channelled traditions, and the real star cluster behind it.', '(Pleiad|Seven Sisters)', 60),
  ('sirian', 'Sirians', 'lineage', 'The Sirian lineage in contact traditions, the Dogon debate and the brightest star in the night sky.', '(Sirius|Sirian|Dogon)', 61),
  ('arcturian', 'Arcturians', 'lineage', 'The Arcturian lineage in channelled traditions and the red giant Arcturus.', '(Arcturus|Arcturian)', 62),
  ('mind-practice', 'Breath, sound and attention', 'practice', 'Practices of breath, sound and attention, and what research says about them.', '(meditat|breath|mindful|attention|default mode)', 70)
on conflict (slug) do nothing;

create or replace function private.link_topics(_ref text) returns void language sql security definer set search_path = public as $$
  insert into public.topic_links (topic, ref)
  select t.slug, b.ref from public.topics t, public.briefs b
   where b.ref = _ref and b.status = 'done'
     and (coalesce(b.title, '') || ' ' || coalesce(b.summary, '') || ' ' || coalesce(left(b.body, 1500), '')) ~* t.pattern
  on conflict do nothing;
$$;
create or replace function private.briefs_link_topics() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' then perform private.link_topics(new.ref); end if;
  return new;
end $$;
drop trigger if exists briefs_link_topics on public.briefs;
create trigger briefs_link_topics after insert or update of status, title, summary on public.briefs for each row execute function private.briefs_link_topics();
-- Link everything written so far.
insert into public.topic_links (topic, ref)
select t.slug, b.ref from public.topics t, public.briefs b
 where b.status = 'done' and (coalesce(b.title, '') || ' ' || coalesce(b.summary, '') || ' ' || coalesce(left(b.body, 1500), '')) ~* t.pattern
on conflict do nothing;

-- 2. The daily edition ──────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.editions (
  day date primary key,
  number int not null unique,
  lead_ref text references public.briefs(ref) on delete set null,
  refs text[] not null default '{}',
  record_ref text references public.briefs(ref) on delete set null,
  lesson_ref text references public.briefs(ref) on delete set null,
  question text,
  published_at timestamptz not null default now()
);
alter table public.editions enable row level security;
drop policy if exists editions_read on public.editions;
create policy editions_read on public.editions for select to anon, authenticated using (true);

-- Today's edition: the lead (the newest well-sourced Wire brief of the last 30 hours), one more story from each other
-- section, one Record entry and one lesson by turn, and the lead's discussion question. Safe to run again.
create or replace function private.build_edition(_day date default (now() at time zone 'utc')::date) returns int
language plpgsql security definer set search_path = public as $$
declare lead record; picks text[]; rec text; les text; n int;
begin
  if exists (select 1 from public.editions where day = _day) then return null; end if;
  select b.ref, b.question, w.topic into lead
    from public.briefs b join public.wire_items w on w.id::text = substr(b.ref, 6)
   where b.kind = 'wire' and b.status = 'done' and b.headline_ours and w.published_at > now() - interval '30 hours'
     and (select count(*) from jsonb_array_elements(coalesce(b.sources, '[]'::jsonb)) x where x->>'url' !~ 'news\.google\.com') >= 2
   order by (w.topic = 'disclosure') desc, w.published_at desc limit 1;
  if not found then return null; end if;
  select coalesce(array_agg(ref), '{}') into picks from (
    select distinct on (w.topic) b.ref
      from public.briefs b join public.wire_items w on w.id::text = substr(b.ref, 6)
     where b.kind = 'wire' and b.status = 'done' and b.headline_ours and b.ref <> lead.ref and w.topic <> lead.topic
       and w.published_at > now() - interval '36 hours'
     order by w.topic, w.published_at desc) s;
  n := coalesce((select max(number) from public.editions), 0) + 1;
  select ref into rec from public.briefs where kind in ('archive', 'timeline') and status = 'done' order by ref offset (n % greatest(1, (select count(*) from public.briefs where kind in ('archive', 'timeline') and status = 'done'))) limit 1;
  select ref into les from public.briefs where kind = 'lesson' and status = 'done' order by ref offset (n % greatest(1, (select count(*) from public.briefs where kind = 'lesson' and status = 'done'))) limit 1;
  insert into public.editions (day, number, lead_ref, refs, record_ref, lesson_ref, question)
  values (_day, n, lead.ref, picks, rec, les, lead.question);
  return n;
end $$;
revoke all on function private.build_edition(date) from public, anon, authenticated;
select cron.unschedule('alienbook-edition') where exists (select 1 from cron.job where jobname = 'alienbook-edition');
select cron.schedule('alienbook-edition', '30 4 * * *', $$ select private.build_edition(); $$);
select private.build_edition();

-- 3. Claim status ───────────────────────────────────────────────────────────────────────────────────────────────
alter table public.briefs add column if not exists claim_status text check (claim_status is null or claim_status in ('documented', 'reported', 'claimed', 'disputed'));
alter table public.briefs add column if not exists claims jsonb;

-- 4. Saved articles ─────────────────────────────────────────────────────────────────────────────────────────────
create table if not exists public.saved_items (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  ref text not null references public.briefs(ref) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, ref)
);
alter table public.saved_items enable row level security;
drop policy if exists saved_items_own on public.saved_items;
create policy saved_items_own on public.saved_items for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Grants: explicit and minimal (Supabase's defaults give API roles write privileges on every new table).
revoke all on public.topics, public.topic_links, public.editions, public.saved_items from anon, authenticated;
grant select on public.topics, public.topic_links, public.editions to anon, authenticated;
grant select, insert, delete on public.saved_items to authenticated;
revoke all on function private.link_topics(text) from public, anon, authenticated;
