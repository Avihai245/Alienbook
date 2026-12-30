-- 20261230220000 — For you learns what each being likes.
-- Design: docs/08-organic-exposure.md, "Interests". Until now ranking knew WHO a being likes (follows, affinity) but not
-- WHAT. This adds subjects:
--   1. every post is matched to a few subjects (private.interest_topics) when it is written;
--   2. each being gets a score per subject, computed on request from what they did (likes, reposts, saves, replies, posts,
--      really reading a post, opening an article), minus "Not interested" and subjects they keep scrolling past;
--   3. For you, Beams and Who to follow lift subjects a being likes and lower the ones they don't. Older posts they have
--      not seen can return for a subject they like, so a small network still has something to show;
--   4. the being sees and edits all of it (/settings/interests), can start over, or turn it off.
-- Reads are kept as a daily total per subject, never as a list of what was read.

-- ───────────────────────────── subjects ─────────────────────────────
create table if not exists private.interest_topics (key text primary key, label text not null, pattern text not null, sort integer not null);
insert into private.interest_topics (key, label, pattern, sort) values
  ('ufo', 'UFO sightings', $p$(^|[^a-z])(ufos?|uaps?|sighting|flying saucer|tic.?tac|unidentified|abduct|close encounter|roswell|lights in the sky|eyewitness|unexplained (light|object))|חייזר|עב["״]מ$p$, 10),
  ('disclosure', 'Disclosure', $p$(^|[^a-z])(disclos|whistleblow|pentagon|congress|senate|declassif|classified|aaro([^a-z]|$)|grusch|blue book|cover.?up|roswell|official release|government (ufo|uap|records|files)|military)$p$, 20),
  ('space', 'Space', $p$#space|(^|[^a-z])(outer space|spacecraft|space station|space telescope|nasa|galax|nebula|planet|mars([^a-z]|$)|jupiter|saturn|europa([^a-z]|$)|the moon|hubble|webb|jwst|telescope|comet|asteroid|meteor|aurora|black hole|supernova|milky way|astronom|stars?([^a-z]|$)|stargaz|starlight|night sky|solar system|universe([^a-z]|$)|orbit|voyager|golden record|light.years?|spaceship)|חלל|כוכב$p$, 30),
  ('life', 'Life out there', $p$(^|[^a-z])(exoplanet|alien life|extraterrestrial|seti([^a-z]|$)|technosignature|biosignature|habitable|signs of life|fermi|first contact|drake equation)$p$, 40),
  ('ancient', 'Ancient mysteries', $p$(^|[^a-z])(ancient|pyramid|egypt|sumer|anunnaki|atlant(is|ean)|lemuria|megalith|stonehenge|g[oö]bekli|maya([^a-z]|$)|mayan|temple|archaeolog|cuneiform|lost civili|tablet|stone pillars|standing stones|carved|bronze disc|antikythera|tombs?([^a-z]|$)|thousands? years|legend)|[0-9],[0-9]{3} years ago$p$, 50),
  ('starseeds', 'Starseeds and lineages', $p$(^|[^a-z])(starseed|star seed|pleiad|siri(an|us)|arctur|lyra|andromed|orion|drac(o|onian)|reptil|mantis|mantid|zeta|gr[ae]ys([^a-z]|$)|lineage|council|galactic|federation)$p$, 60),
  ('mind', 'Consciousness', $p$(^|[^a-z])(conscious|awareness|brain|neuro|psychedel|quantum|microtubul|near.death|out.of.body|pineal|third eye|telepath|your mind|the mind)|תודעה$p$, 70),
  ('meditation', 'Meditation and breath', $p$(^|[^a-z])(meditat|breath|exhale|mindful|stillness|chakra|kundalini|yoga|mantra|sit quietly|sit in silence|nervous system|calm([^a-z]|$)|slow down|deep rest)|מדיטציה|נשימה$p$, 80),
  ('sound', 'Sound and frequency', $p$(^|[^a-z])(frequenc|sound|music|vibrat|solfeggio|schumann|binaural|cymatic|resonan|tuning fork|gong|singing bowl)|[0-9] ?hz([^a-z]|$)$p$, 90),
  ('healing', 'Healing and energy', $p$(^|[^a-z])(heal|crystal|reiki|aura([^a-z]|$)|auric|light codes?([^a-z]|$)|light body|energy (body|field|work)|trauma|cleans)|ריפוי$p$, 100),
  ('dreams', 'Dreams and sleep', $p$(^|[^a-z])(dream|sleep|lucid|astral|nightmare)|חלום|חלומות$p$, 110),
  ('growth', 'Inner growth', $p$(^|[^a-z])(fears?([^a-z]|$)|shadow|forgiv|self.love|purpose|awaken|enlighten|soul|sovereign|surrender|intuition|let(ting)? go|gratitude|outgrow|outgrew|inner child|sacred|kindness|kindest|your peace|honest(y| sentence)|comparison|courage|discipline|proud|younger self|you belong)|נשמה$p$, 120),
  ('symbols', 'Symbols and sacred geometry', $p$(^|[^a-z])(geometr|symbol|tarot|astrolog|numerolog|zodiac|hermetic|kabbal|gnostic|runes?([^a-z]|$)|mandala|merkaba|11:11|synchronicit)$p$, 130),
  ('earth', 'Earth and nature', $p$(^|[^a-z])(oceans?([^a-z]|$)|forest|gaia|mother earth|nature([^a-z]|$)|animals?([^a-z]|$)|whale|dolphin|trees?([^a-z]|$)|volcan|ley line|solar storm|magnetic field|our planet|fungal|fungi|tardigrade|river|did you know\? the earth|species of|birds?([^a-z]|$))$p$, 140),
  ('stories', 'Personal stories', $p$(^|[^a-z])(newcomer|my (family|sister|brother|mother|father|wife|husband|partner|story|therapist|friends?)|homesick|belong|happened to me|i (saw|felt|remember)|last night)$p$, 150),
  ('science', 'Science and technology', $p$(^|[^a-z])(scien|physic|research|experiment|artificial intel|technolog|robot|stud(y|ies)([^a-z]|$)|data([^a-z]|$)|laborator|engineer|dna([^a-z]|$)|fossil)$p$, 160),
  ('art', 'Art and creation', $p$(^|[^a-z])(art([^a-z]|$)|artist|artwork|poem|poet|paint|drawing|sculpt|creativ|creation)$p$, 170)
on conflict (key) do update set label = excluded.label, pattern = excluded.pattern, sort = excluded.sort;

-- The #FrequencyCard tag marks a format, not a subject. Only the first 4000 characters are read.
create or replace function private.interests_of(_text text) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(i.key order by i.sort), '{}') from private.interest_topics i
   where regexp_replace(left(coalesce(_text, ''), 4000), '#frequencycard', ' ', 'gi') ~* i.pattern;
$$;

create table if not exists private.transmission_topics (
  transmission_id uuid not null references public.transmissions(id) on delete cascade,
  topic text not null references private.interest_topics(key) on delete cascade,
  author_id uuid,
  created_at timestamptz not null,
  weight real not null,               -- a post about four things says less about each of them: 1 / sqrt(subjects)
  primary key (transmission_id, topic)
);
create index if not exists transmission_topics_recent on private.transmission_topics (topic, created_at desc);

create or replace function private.tag_transmission(t public.transmissions) returns void
language plpgsql security definer set search_path = '' as $$
declare ks text[];
begin
  delete from private.transmission_topics x where x.transmission_id = t.id;
  if t.parent_id is not null or t.deleted_at is not null then return; end if;
  ks := private.interests_of(t.content);
  if t.frequency_tag = 'CosmicArt' and not ('art' = any (ks)) then ks := ks || 'art'::text; end if;
  insert into private.transmission_topics (transmission_id, topic, author_id, created_at, weight)
  select t.id, k, t.author_id, t.created_at, 1 / sqrt(greatest(cardinality(ks), 1)) from unnest(ks) k;
end $$;
create or replace function private.transmissions_tag() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform private.tag_transmission(new); return null; end $$;
drop trigger if exists transmissions_tag_ins on public.transmissions;
create trigger transmissions_tag_ins after insert on public.transmissions
  for each row when (new.parent_id is null) execute function private.transmissions_tag();
drop trigger if exists transmissions_tag_upd on public.transmissions;
create trigger transmissions_tag_upd after update of content, frequency_tag, deleted_at on public.transmissions
  for each row when (new.parent_id is null) execute function private.transmissions_tag();
do $$ declare r public.transmissions; begin
  for r in select * from public.transmissions t where t.parent_id is null and t.deleted_at is null loop perform private.tag_transmission(r); end loop;
end $$;

-- ───────────────────────────── what a being told us or did ─────────────────────────────
create table if not exists private.interest_prefs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  enabled boolean not null default true,
  reset_at timestamptz                -- "Start over": nothing before this counts
);
create table if not exists private.interest_choices (
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null references private.interest_topics(key) on delete cascade,
  choice smallint not null check (choice in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, topic)
);
create table if not exists private.interest_signals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic text not null references private.interest_topics(key) on delete cascade,
  day date not null,
  weight real not null,
  primary key (user_id, topic, day)
);
do $$ declare t text; begin
  foreach t in array array['interest_topics', 'transmission_topics', 'interest_prefs', 'interest_choices', 'interest_signals'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ───────────────────────────── scores ─────────────────────────────
-- One score per subject, about -1 (not for me) to 1 (love it); -2 when the being chose "less".
--   liked    = sum of weighted actions, halved every 21 days
--   expected = this subject's share of everything they were shown × everything they liked
--   Scrolling past a subject only counts against it when they did like other things (liked < expected / 2), and softly.
create or replace function private.interest_scores(_uid uuid)
returns table (topic text, score double precision)
language sql stable security definer set search_path = '' as $$
  with pref as (
    select coalesce((select p.enabled from private.interest_prefs p where p.user_id = _uid), true) as enabled,
           greatest(now() - interval '90 days', (select p.reset_at from private.interest_prefs p where p.user_id = _uid)) as since
  ), acts as (
    (select r.transmission_id as id, r.created_at as at,
            case r.type when 'resonate' then 1.0 when 'activate' then 1.2 when 'codex' then 1.5 when 'transmit' then 2.0 when 'dissonance' then -2.0 end as w
       from public.reactions r, pref where r.user_id = _uid and r.created_at > pref.since order by r.created_at desc limit 500)
    union all
    (select t.root_id, t.created_at, 2.0 from public.transmissions t, pref
      where t.author_id = _uid and t.parent_id is not null and t.deleted_at is null and t.root_author_id is distinct from _uid
        and t.created_at > pref.since order by t.created_at desc limit 200)
    union all
    (select t.id, t.created_at, 1.5 from public.transmissions t, pref
      where t.author_id = _uid and t.parent_id is null and t.deleted_at is null and t.created_at > pref.since order by t.created_at desc limit 100)
  ), marks as (
    select tt.topic, a.w * tt.weight * power(0.5, extract(epoch from now() - a.at) / 86400.0 / 21) as w
      from acts a join private.transmission_topics tt on tt.transmission_id = a.id
    union all
    select s.topic, s.weight * power(0.5, greatest(current_date - s.day, 0) / 21.0)
      from private.interest_signals s, pref where s.user_id = _uid and s.day >= pref.since::date
  ), liked as (
    select m.topic, coalesce(sum(m.w) filter (where m.w > 0), 0)::float8 as pos, coalesce(-sum(m.w) filter (where m.w < 0), 0)::float8 as neg from marks m group by 1
  ), shown as (
    select tt.topic, sum(tt.weight)::float8 as n
      from (select distinct x.transmission_id from (
              select v.transmission_id from public.post_views v, pref
               where v.viewer_id = _uid and v.created_at > greatest(pref.since, now() - interval '30 days') order by v.created_at desc limit 1000) x) d
      join private.transmission_topics tt on tt.transmission_id = d.transmission_id group by 1
  ), t as (
    select i.key, i.sort, coalesce(l.pos, 0) as pos, coalesce(l.neg, 0) as neg, c.choice,
           coalesce(s.n, 0) / greatest(sum(coalesce(s.n, 0)) over (), 1) * sum(coalesce(l.pos, 0)) over () as expected
      from private.interest_topics i left join liked l on l.topic = i.key left join shown s on s.topic = i.key
      left join private.interest_choices c on c.user_id = _uid and c.topic = i.key
  ), r as (select t.*, t.pos - 0.5 * t.expected as raw from t)
  select r.key, (case r.choice when -1 then -2.0 when 1 then 1.0
           else (case when r.raw >= 0 then r.raw / (r.raw + 3) else 0.5 * r.raw / (3 - r.raw) end) - r.neg / (r.neg + 3) end)::float8
    from r, pref where pref.enabled order by r.sort;
$$;
revoke all on function private.interests_of(text), private.tag_transmission(public.transmissions), private.transmissions_tag(), private.interest_scores(uuid) from public, anon, authenticated;

-- What the ranker needs, read once per request. Only for the caller themself (or a staff preview), like viewer_context.
-- cand: newest posts about the subjects they like that they have not seen. While someone scrolls, `alienbook.feed_since`
-- (set by get_feed and get_beams for page two onwards) keeps posts seen on the way from changing the order.
create or replace function private.viewer_interests(_viewer uuid,
  out topics text[], out scores double precision[], out cand uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare _asof timestamptz := coalesce(nullif(current_setting('alienbook.feed_since', true), '')::timestamptz, now());
begin
  topics := '{}'; scores := '{}'; cand := '{}';
  if _viewer is null then return; end if;
  if _viewer is distinct from (select auth.uid()) and not private.is_staff(array['super_admin', 'admin']) then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  select coalesce(array_agg(s.topic), '{}'), coalesce(array_agg(s.score), '{}') into topics, scores
    from private.interest_scores(_viewer) s where abs(s.score) >= 0.05;
  select coalesce(array_agg(distinct x.id), '{}') into cand
    from (select u.t from unnest(topics, scores) u(t, s) where u.s >= 0.15 order by u.s desc limit 6) liked
    cross join lateral (
      select tt.transmission_id as id from private.transmission_topics tt
       where tt.topic = liked.t and tt.created_at > now() - interval '120 days' and tt.author_id is distinct from _viewer
         and not exists (select 1 from public.post_views v where v.transmission_id = tt.transmission_id and v.viewer_id = _viewer and v.created_at <= _asof)
       order by tt.created_at desc limit 25) x;
end $$;
revoke all on function private.viewer_interests(uuid) from public;
grant execute on function private.viewer_interests(uuid) to anon, authenticated, service_role;

-- How well each post fits: its best liked subject plus its worst disliked one, and which subject that was.
create or replace function private.post_interest(_ids uuid[], _topics text[], _scores double precision[])
returns table (id uuid, fit double precision, topic text)
language sql stable security definer set search_path = '' as $$
  select tt.transmission_id, greatest(max(u.s), 0) + least(min(u.s), 0),
         case when max(u.s) > 0 then (array_agg(u.t order by u.s desc))[1] end
    from private.transmission_topics tt join unnest(_topics, _scores) u(t, s) on u.t = tt.topic
   where tt.transmission_id = any (_ids) group by 1;
$$;
revoke all on function private.post_interest(uuid[], text[], double precision[]) from public;
grant execute on function private.post_interest(uuid[], text[], double precision[]) to anon, authenticated, service_role;

-- ───────────────────────────── ranking ─────────────────────────────
insert into private.ranking_params (key, grp, label, description, def, min, max, step, sort) values
  ('ranking.interest_weight',  'Interests', 'Interest weight', 'How strongly subjects a being likes or dislikes move a post (multiplier e^(weight × score); 0 = off).', 0.9, 0, 2, 0.05, 55),
  ('ranking.interest_stretch', 'Interests', 'Longer life for liked subjects', 'Unseen posts about a loved subject age this many times slower, so good older posts still appear.', 6, 0, 30, 0.5, 56),
  ('ranking.topic_decay',      'Interests', 'Same-subject decay', 'Each further post about the same liked subject keeps this share of its score, so For you stays varied.', 0.9, 0.1, 1, 0.05, 57),
  ('ranking.topic_floor',      'Interests', 'Same-subject floor', 'Lowest multiplier the same-subject decay can reach.', 0.45, 0, 1, 0.05, 58)
on conflict (key) do update set grp = excluded.grp, label = excluded.label, description = excluded.description,
  def = excluded.def, min = excluded.min, max = excluded.max, step = excluded.step, sort = excluded.sort;

-- Edits inside long functions: the current definition is read and changed in place, so nothing else in them can drift.
-- Stops if an expected text is not there exactly once.
create or replace function pg_temp.edit(_fn regprocedure, _edits text[][]) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn); i integer;
begin
  for i in 1 .. array_length(_edits, 1) loop
    if (length(d) - length(replace(d, _edits[i][1], ''))) / length(_edits[i][1]) <> 1 then
      raise exception 'edit %: expected text not found exactly once: %', _fn, _edits[i][1]; end if;
    d := replace(d, _edits[i][1], _edits[i][2]);
  end loop;
  execute d;
end $$;

do $do$ begin
if position('viewer_interests' in pg_get_functiondef('private.for_you(uuid, boolean, boolean)'::regprocedure)) = 0 then
  perform pg_temp.edit('private.for_you(uuid, boolean, boolean)', array[
    [$a$  cand public.transmissions[];
begin
  select * into vc from private.viewer_context(_viewer);$a$, $b$  cand public.transmissions[]; vi record;
  int_w float8 := (cfg ->> 'interest_weight')::float8; int_life float8 := (cfg ->> 'interest_stretch')::float8;
  t_decay float8 := (cfg ->> 'topic_decay')::float8; t_floor float8 := (cfg ->> 'topic_floor')::float8;
begin
  select * into vc from private.viewer_context(_viewer);
  select * into vi from private.viewer_interests(_viewer);$b$],
    [$a$    union all
    -- communities the viewer joined$a$, $b$    union all
    -- interests: unseen posts about subjects the viewer likes, up to 120 days old
    (select t from public.transmissions t
      where int_w > 0 and t.id = any (vi.cand) and t.parent_id is null and t.deleted_at is null
        and (not _enforce or private.can_view_transmission(t.id, v))
        and not (t.author_id = any(muted) or t.id = any(dis) or (cardinality(kw) > 0 and exists (select 1 from unnest(kw) w where position(w in lower(t.content)) > 0))))
    union all
    -- communities the viewer joined$b$],
    [$a$           (vc.species is not null and sg.species = vc.species) as same_lineage,$a$, $b$           (vc.species is not null and sg.species = vc.species) as same_lineage,
           case when int_w > 0 then coalesce(pi.fit, 0) else 0 end as fit, case when int_w > 0 then pi.topic end as topic,
           ((c.row).id = any (vi.cand)) as unseen_fit,$b$],
    [$a$      left join unnest(vc.aff_authors, vc.aff_n)$a$, $b$      left join private.post_interest(array(select (c3.row).id from c c3), vi.topics, vi.scores) pi on pi.id = (c.row).id
      left join unnest(vc.aff_authors, vc.aff_n)$b$],
    [$a$power(0.5, f.age_h / half_life) as decay$a$, $b$power(0.5, f.age_h / (half_life * (1 + case when f.unseen_fit then int_life * greatest(f.fit, 0) else 0 end))) as decay$b$],
    [$a$(case when f.same_lineage and not f.in_net then lin_boost else 1 end) as rel_f$a$, $b$(case when f.same_lineage and not f.in_net then lin_boost else 1 end) * exp(int_w * greatest(f.fit, 0)) as rel_f$b$],
    [$a$greatest(power(fat_f, f.fat), 0.1) as fb_f$a$, $b$greatest(power(fat_f, f.fat), 0.1) * exp(int_w * least(f.fit, 0)) as fb_f$b$],
    [$a$order by sc.s0 desc, sc.ca desc)) - 1)) as sd,$a$, $b$order by sc.s0 desc, sc.ca desc)) - 1))
             * (case when sc.topic is null then 1 else t_floor + (1 - t_floor) * power(t_decay, (row_number() over (partition by sc.topic order by sc.s0 desc, sc.ca desc)) - 1) end) as sd,$b$],
    [$a$when fin.promoted then 'new_voice'$a$, $b$when fin.promoted then 'new_voice' when fin.fit >= 0.15 then 'interest'$b$],
    [$a$when fin.in_comm then 'community' else 'global' end$a$, $b$when fin.in_comm then 'community' when fin.unseen_fit then 'interest' else 'global' end$b$],
    [$a$'relationship', round(fin.rel_f::numeric, 3),$a$, $b$'relationship', round(fin.rel_f::numeric, 3), 'interest', round(fin.fit::numeric, 3),$b$]]);
end if;
end $do$;
do $do$ begin
if position('viewer_interests' in pg_get_functiondef('public.suggest_beings(integer)'::regprocedure)) = 0 then
  -- Who to follow: beings who post about what you like.
  perform pg_temp.edit('public.suggest_beings(integer)', array[
    [$a$        fl uuid[] := '{}'; my_species$a$, $b$        vi record; fl uuid[] := '{}'; my_species$b$],
    [$a$  with cand as ($a$, $b$  select * into vi from private.viewer_interests(v);
  with fans as (
    select tt.author_id as id, avg(u.s) * least(count(distinct tt.transmission_id) / 3.0, 1) as fit
      from unnest(vi.topics, vi.scores) u(t, s) join private.transmission_topics tt on tt.topic = u.t
     where tt.created_at > now() - interval '60 days' and tt.author_id is not null group by 1
  ), cand as ($b$],
    [$a$then 0.5 else 0 end as sc$a$, $b$then 0.5 else 0 end + 1.5 * coalesce(fa.fit, 0) as sc$b$],
    [$a$      left join public.author_signals sig on sig.author_id = p.id$a$, $b$      left join public.author_signals sig on sig.author_id = p.id
      left join fans fa on fa.id = p.id$b$]]);
  perform pg_temp.edit('public.export_my_data()', array[
    [$a$    'membership_waitlist', $a$, $b$    'interests', jsonb_build_object(
      'learning_on', coalesce((select ip.enabled from private.interest_prefs ip where ip.user_id = v), true),
      'choices', (select jsonb_object_agg(ic.topic, ic.choice) from private.interest_choices ic where ic.user_id = v),
      'reading_by_day', (select jsonb_agg(jsonb_build_object('subject', s.topic, 'day', s.day, 'weight', s.weight) order by s.day, s.topic) from private.interest_signals s where s.user_id = v)),
    'membership_waitlist', $b$]]);
end if;
end $do$;

-- ───────────────────────────── Beams, For you ─────────────────────────────
-- Videos and Frequency Cards, two cards then a video, each ordered for this viewer. Same exclusions as every feed.
create or replace function public.get_beams(_limit integer default 30, _offset integer default 0, _asof timestamptz default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 600);
        at timestamptz := least(coalesce(_asof, now()), now()); vc record; vi record; items jsonb; n integer;
        w float8 := (private.ranking_cfg() ->> 'interest_weight')::float8;
begin
  perform set_config('alienbook.feed_since', case when off > 0 and _asof is not null then at::text else '' end, true);
  select * into vc from private.viewer_context(v);
  select * into vi from private.viewer_interests(v);
  with c as (
    (select t as row, true as vid from public.transmissions t
      where t.parent_id is null and t.deleted_at is null and cardinality(t.media_urls) > 0
        and exists (select 1 from unnest(t.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)')
      order by t.created_at desc limit 300)
    union all
    (select t, false from public.transmission_hashtags h join public.transmissions t on t.id = h.transmission_id
      where h.tag = 'frequencycard' and t.parent_id is null and t.deleted_at is null and coalesce(cardinality(t.media_urls), 0) = 0
        and char_length(t.content) <= 220
      order by t.created_at desc limit 300)
  ), s as (
    select c.row, c.vid, (c.row).created_at as ca,
           (1 + ln(1 + greatest(coalesce((c.row).resonate_count, 0) + 2 * coalesce((c.row).transmit_count, 0) + 1.5 * coalesce((c.row).codex_count, 0)
                                + 3 * (c.row).reply_count - 10 * coalesce((c.row).dissonance_count, 0), 0)))
             * power(0.5, extract(epoch from now() - (c.row).created_at) / 3600.0 / (72 * (1 + 4 * greatest(coalesce(pi.fit, 0), 0))))
             * exp(w * coalesce(pi.fit, 0))
             * (case when (c.row).author_id = any (vc.fl) then 1.5 else 1 end) * (1 + 0.35 * ln(1 + coalesce(af.n, 0)))
             * (case when (c.row).id = any (vc.seen) then 0.05 else 1 end) as sc
      from c
      left join private.post_interest(array(select (c2.row).id from c c2), vi.topics, vi.scores) pi on pi.id = (c.row).id
      left join unnest(vc.aff_authors, vc.aff_n) af(a, n) on af.a = (c.row).author_id
     where not (v is not null and (c.row).author_id is distinct from v and ((c.row).author_id = any (vc.muted) or (c.row).id = any (vc.dis)
            or (cardinality(vc.kw) > 0 and exists (select 1 from unnest(vc.kw) k where position(k in lower((c.row).content)) > 0))))
  ), o as (
    select s.row, s.ca, (row_number() over (partition by s.vid order by s.sc desc, s.ca desc) - 1) / (case when s.vid then 1 else 2 end) as grp, s.vid, s.sc from s
  ), pg as (select o.*, row_number() over (order by o.grp, o.vid, o.sc desc, o.ca desc) as rn from o order by rn offset off limit lim)
  select jsonb_agg(private.post_json(pg.row, v) order by pg.rn), count(*) into items, n from pg;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('offset', off + lim, 'before', at) end);
end $$;
revoke all on function public.get_beams(integer, integer, timestamptz) from public;
grant execute on function public.get_beams(integer, integer, timestamptz) to anon, authenticated;

-- ───────────────────────────── the being's own controls ─────────────────────────────
create or replace function public.my_interests() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is not null then jsonb_build_object(
    'on', coalesce((select p.enabled from private.interest_prefs p where p.user_id = (select auth.uid())), true),
    'chosen', exists (select 1 from private.interest_choices c where c.user_id = (select auth.uid())),
    'topics', (select jsonb_agg(jsonb_build_object('key', i.key, 'label', i.label, 'choice', coalesce(c.choice, 0), 'score', round(coalesce(s.score, 0)::numeric, 3)) order by i.sort)
                 from private.interest_topics i
                 left join private.interest_choices c on c.topic = i.key and c.user_id = (select auth.uid())
                 left join private.interest_scores((select auth.uid())) s on s.topic = i.key)) end;
$$;

-- {"space": 1, "dreams": -1, "sound": 0}: more, less, or let For you decide.
create or replace function public.set_interests(_choices jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if jsonb_typeof(_choices) is distinct from 'object' or exists (
       select 1 from jsonb_each_text(_choices) e where e.value not in ('-1', '0', '1') or not exists (select 1 from private.interest_topics i where i.key = e.key)) then
    raise exception 'invalid interests' using errcode = '22023';
  end if;
  delete from private.interest_choices c using jsonb_each_text(_choices) e where c.user_id = v and c.topic = e.key;
  insert into private.interest_choices (user_id, topic, choice) select v, e.key, e.value::smallint from jsonb_each_text(_choices) e where e.value <> '0';
  return public.my_interests();
end $$;

-- Turning learning off also deletes what was learned from reading.
create or replace function public.set_interest_learning(_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null or _on is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into private.interest_prefs (user_id, enabled) values (v, _on) on conflict (user_id) do update set enabled = excluded.enabled;
  if not _on then delete from private.interest_signals s where s.user_id = v; end if;
  return public.my_interests();
end $$;

create or replace function public.reset_interests() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from private.interest_signals s where s.user_id = v;
  delete from private.interest_choices c where c.user_id = v;
  insert into private.interest_prefs (user_id, reset_at) values (v, now()) on conflict (user_id) do update set reset_at = now();
  return public.my_interests();
end $$;

-- What a being really read ('read': stayed on a post; 'open': opened a post or an article; 'more': asked for more like it).
-- It only ever changes the caller's own feed. At most 8 points per subject per day, so one long evening cannot take over.
create or replace function public.record_interest(_kind text, _posts uuid[] default '{}', _topics text[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); w real := case _kind when 'read' then 0.4 when 'open' then 0.8 when 'more' then 3 end;
begin
  if v is null or w is null or not coalesce((select p.enabled from private.interest_prefs p where p.user_id = v), true) then return; end if;
  insert into private.interest_signals as s (user_id, topic, day, weight)
  select v, x.topic, current_date, least(sum(x.w), 8) from (
    select tt.topic, w * tt.weight as w from private.transmission_topics tt
     where tt.transmission_id = any (_posts[1:50]) and tt.author_id is distinct from v and private.can_view_transmission(tt.transmission_id, v)
    union all
    select i.key, w / sqrt(greatest(cardinality(_topics[1:20]), 1)) from private.interest_topics i where i.key = any (_topics[1:20])) x
   group by x.topic
  on conflict (user_id, topic, day) do update set weight = least(s.weight + excluded.weight, 8);
end $$;
revoke all on function public.my_interests(), public.set_interests(jsonb), public.set_interest_learning(boolean), public.reset_interests(), public.record_interest(text, uuid[], text[]) from public, anon;
grant execute on function public.my_interests(), public.set_interests(jsonb), public.set_interest_learning(boolean), public.reset_interests(), public.record_interest(text, uuid[], text[]) to authenticated;
