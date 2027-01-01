-- Communities for every subject, and discussions with a title.
-- 1. communities.subject: one of 20 broad subjects (src/features/subjects/subjects.ts has the names). `topic` stays the free word.
-- 2. transmissions.title: a discussion in a community can have a title. Written once, with the post; deleted with the post.
-- 3. subject_feed() and get_subjects(): the discussions and numbers behind /topics and /topics/<subject>.
-- 4. The Alienbook page opens one question in each empty community, and its two daily questions go to the communities first.
-- Additive: the site that is live before this keeps working. Rollback: supabase/rollback/20270102100000_every_subject.down.sql

create or replace function pg_temp.patch(_fn regprocedure, _from text, _to text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn);
begin
  if position(_to in d) > 0 then return; end if;
  if (length(d) - length(replace(d, _from, ''))) / length(_from) <> 1 then raise exception 'patch %: expected text not found exactly once: %', _fn, _from; end if;
  execute replace(d, _from, _to);
end $$;

-- ── 1. subjects ─────────────────────────────────────────────────────────
alter table public.communities add column if not exists subject text;
alter table public.communities drop constraint if exists communities_subject_check;
alter table public.communities add constraint communities_subject_check check (subject in (
  'world', 'technology', 'science', 'space-ufos', 'history', 'work-money', 'health-mind', 'sport', 'games', 'film-tv',
  'music', 'books', 'art-photo', 'food', 'travel', 'nature-animals', 'home-family', 'love-friendship', 'learning', 'everyday'));
create index if not exists idx_communities_subject on public.communities (subject) where status = 'active';
grant select (subject), insert (subject), update (subject) on public.communities to authenticated;
grant select (subject) on public.communities to anon;
update public.communities c set subject = v.subject from (values
  ('sky-watch', 'space-ufos'), ('the-record', 'space-ufos'), ('lineages', 'space-ufos'), ('ancient-records', 'history'), ('mind-practice', 'health-mind'),
  ('ai-technology', 'technology'), ('sport', 'sport'), ('books', 'books'), ('work-business', 'work-money'), ('love-friendship', 'love-friendship'),
  ('music', 'music'), ('pets', 'nature-animals'), ('kitchen-table', 'food'), ('home-family', 'home-family'), ('travel', 'travel')) v(slug, subject)
 where c.slug = v.slug and c.subject is null;

-- A sixth, optional argument. The old call (five named arguments) still finds this function.
do $$
declare d text;
begin
  if to_regprocedure('public.list_communities(text,text,text,integer,integer)') is null then return; end if;
  d := pg_get_functiondef('public.list_communities(text,text,text,integer,integer)'::regprocedure);
  if position('_offset integer DEFAULT 0)' in d) = 0 or position('and (_topic is null or c.topic = _topic)' in d) = 0 or position('''topic'', p.topic,' in d) = 0 then
    raise exception 'list_communities is not the version this migration was written for';
  end if;
  d := replace(d, '_offset integer DEFAULT 0)', '_offset integer DEFAULT 0, _subject text DEFAULT NULL::text)');
  d := replace(d, 'and (_topic is null or c.topic = _topic)', 'and (_topic is null or c.topic = _topic) and (_subject is null or c.subject = _subject)');
  d := replace(d, '''topic'', p.topic,', '''topic'', p.topic, ''subject'', p.subject,');
  drop function public.list_communities(text, text, text, integer, integer);
  execute d;
end $$;
revoke all on function public.list_communities(text, text, text, integer, integer, text) from public;
grant execute on function public.list_communities(text, text, text, integer, integer, text) to anon, authenticated, service_role;
select pg_temp.patch('public.get_community(text)', $a$'topic', c.topic,$a$, $b$'topic', c.topic, 'subject', c.subject,$b$);

-- ── 2. titles ───────────────────────────────────────────────────────────
alter table public.transmissions add column if not exists title text;
alter table public.transmissions drop constraint if exists transmissions_title_check;
alter table public.transmissions add constraint transmissions_title_check check (title is null or (parent_id is null and char_length(title) between 1 and 200));
grant select (title) on public.transmissions to anon, authenticated;
grant insert (title) on public.transmissions to authenticated;      -- never update: replies answer the title they saw
alter table public.transmissions alter column search_tsv set expression as (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));

select pg_temp.patch('private.transmissions_before_insert()', $a$  new.content := coalesce(new.content, '');
$a$, $b$  new.content := coalesce(new.content, '');
  new.title := nullif(btrim(regexp_replace(coalesce(new.title, ''), '\s+', ' ', 'g')), '');
  if new.title is not null then
    if new.parent_id is not null or new.community_id is null or coalesce(new.is_burst, false) then raise exception 'only a discussion in a community has a title' using errcode = '22023'; end if;
    if char_length(new.title) not between 5 and 200 then raise exception 'a title has 5 to 200 characters' using errcode = '22023'; end if;
  end if;
$b$);
select pg_temp.patch('private.transmissions_before_insert()', $a$char_length(btrim(new.content)) = 0 and coalesce$a$, $b$char_length(btrim(new.content)) = 0 and new.title is null and coalesce$b$);
select pg_temp.patch('private.post_json(public.transmissions,uuid,integer)', $a$    'media_urls', case when t.deleted_at$a$, $b$    'title', case when t.deleted_at is null then t.title end,
    'media_urls', case when t.deleted_at$b$);
-- Moderators read one text, so a title is part of it.
select pg_temp.patch('private.admin_content_json(public.transmissions)', $a$'content', t.content,$a$, $b$'content', concat_ws(E'\n\n', t.title, nullif(t.content, '')),$b$);
select pg_temp.patch('private.post_alerts_send()', $a$left(new.content, 140)$a$, $b$left(coalesce(new.title, new.content), 140)$b$);
select pg_temp.patch('public.delete_transmission(uuid)', $a$set content = '', media_urls$a$, $b$set content = '', title = null, media_urls$b$);
select pg_temp.patch('private.profiles_before_delete()', $a$set content = '',$a$, $b$set content = '', title = null,$b$);

do $$
declare d text; old_sig regprocedure := to_regprocedure('public.create_transmission(uuid,text,text[],text[],public.frequency_tag_type,text,uuid,uuid,uuid,text,boolean,text,text[],timestamptz)');
begin
  if old_sig is null then return; end if;
  d := pg_get_functiondef(old_sig);
  if position('_poll_closes_at timestamp with time zone DEFAULT NULL::timestamp with time zone)' in d) = 0 or position('is_burst, post_type)' in d) = 0
     or position('coalesce(_is_burst, false), ptype);' in d) = 0 then raise exception 'create_transmission is not the version this migration was written for'; end if;
  d := replace(d, '_poll_closes_at timestamp with time zone DEFAULT NULL::timestamp with time zone)', '_poll_closes_at timestamp with time zone DEFAULT NULL::timestamp with time zone, _title text DEFAULT NULL::text)');
  d := replace(d, 'is_burst, post_type)', 'is_burst, post_type, title)');
  d := replace(d, 'coalesce(_is_burst, false), ptype);', 'coalesce(_is_burst, false), ptype, _title);');
  execute format('drop function %s', old_sig);
  execute d;
end $$;
revoke all on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz, text) from public, anon;
grant execute on function public.create_transmission(uuid, text, text[], text[], public.frequency_tag_type, text, uuid, uuid, uuid, text, boolean, text, text[], timestamptz, text) to authenticated, service_role;
select pg_temp.patch('public.publish_posts(jsonb,jsonb)', $a$polls, (_opts ->> 'poll_closes_at')::timestamptz);$a$, $b$polls, (_opts ->> 'poll_closes_at')::timestamptz, _opts ->> 'title');$b$);

-- ── 3. reads ────────────────────────────────────────────────────────────
-- Discussions of one subject (or of all of them) from open communities. Row security decides what the viewer may see.
create or replace function public.subject_feed(_subject text default null, _sort text default 'hot', _offset integer default 0, _limit integer default 20)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 20), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 2000);
        items jsonb; n integer;
begin
  select jsonb_agg(private.post_json(x.t, v) order by x.rn), count(*) into items, n from (
    select t, row_number() over (order by
             case when _sort = 'hot' then private.t_hot_key(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count, t.created_at) end desc nulls last,
             t.created_at desc, t.id desc) as rn
      from public.transmissions t join public.communities c on c.id = t.community_id
     where c.status = 'active' and c.visibility <> 'private' and c.subject is not null and (_subject is null or c.subject = _subject)
       and t.parent_id is null and t.deleted_at is null and not t.is_burst and not private.hidden_for_viewer(t, v)
     order by rn offset off limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

create or replace function public.get_subjects() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.subject, jsonb_build_object('communities', x.n, 'posts', x.posts)), '{}'::jsonb) from (
    select c.subject, count(*) as n, sum((select count(*) from public.transmissions t where t.community_id = c.id and t.parent_id is null
                                             and t.deleted_at is null and t.moderation_state = 'visible')) as posts
      from public.communities c where c.status = 'active' and c.visibility <> 'private' and c.subject is not null group by c.subject) x
$$;
revoke all on function public.subject_feed(text, text, integer, integer), public.get_subjects() from public;
grant execute on function public.subject_feed(text, text, integer, integer), public.get_subjects() to anon, authenticated, service_role;

-- ── 4. questions that open a community ──────────────────────────────────
-- `room`: the community a question belongs to. It is posted there, by the Alienbook page, with its title.
alter table private.official_notes add column if not exists room text;
alter table private.official_notes drop constraint if exists official_notes_check;
alter table private.official_notes add constraint official_notes_check check (room is not null and title is not null and path is null or room is null and (path is null) = (title is null));
insert into private.official_notes (ref, kind, room, title, body) values
  ('room-ai-technology-1', 'question', 'ai-technology', 'Which app did you delete this year, and do you miss it?', 'Tell us what it was, why it went, and what you use instead.'),
  ('room-ai-technology-2', 'question', 'ai-technology', 'What do you use AI for every week, and where does it let you down?', 'Real tasks only. What did you try, what came back, and did you keep it?'),
  ('room-sport-1', 'question', 'sport', 'What got you moving again after a long break?', 'A friend, a race, a doctor, a dog? Tell us what worked and how the first week felt.'),
  ('room-sport-2', 'question', 'sport', 'Which match do you still talk about years later?', 'Say where you watched it and who was with you.'),
  ('room-books-1', 'question', 'books', 'Which book have you given away the most times?', 'Who did you give it to, and did they read it?'),
  ('room-books-2', 'question', 'books', 'Which famous book did you stop reading, and on what page?', 'No shame here. Tell us what lost you.'),
  ('room-work-business-1', 'question', 'work-business', 'What did your first job teach you that you still use?', 'The job, the year, and the lesson.'),
  ('room-work-business-2', 'question', 'work-business', 'What did you pay for in your business that was worth every cent?', 'A tool, a person, a course. And what was a waste?'),
  ('room-love-friendship-1', 'question', 'love-friendship', 'How did you meet your closest friend?', 'The short version or the long one. Both are welcome.'),
  ('room-love-friendship-2', 'question', 'love-friendship', 'How do you make new friends after thirty?', 'What did you try that really led to a second meeting?'),
  ('room-music-1', 'question', 'music', 'Which song do you know every word of, in a language you do not speak?', 'Name the song, and tell us how it found you.'),
  ('room-music-2', 'question', 'music', 'What was the best concert you ever went to, and who played?', 'Small rooms count as much as stadiums.'),
  ('room-pets-1', 'question', 'pets', 'How did your pet get its name?', 'Add a photo if you have one. We would like to meet them.'),
  ('room-pets-2', 'question', 'pets', 'What does your pet do that no one believes until they see it?', 'Describe it, or show us.'),
  ('room-kitchen-table-1', 'question', 'kitchen-table', 'What do you cook when there is nothing in the house?', 'Give us the recipe in three lines.'),
  ('room-kitchen-table-2', 'question', 'kitchen-table', 'Which dish from your home country should everyone try once?', 'Where is it from, what is in it, and what do people get wrong?'),
  ('room-home-family-1', 'question', 'home-family', 'Which rule from your parents do you keep, and which one did you drop?', 'One of each.'),
  ('room-home-family-2', 'question', 'home-family', 'What small thing made your home easier to live in?', 'The cheaper, the better.'),
  ('room-travel-1', 'question', 'travel', 'Which place was nothing like the photos?', 'Better or worse. Where was it, and when did you go?'),
  ('room-travel-2', 'question', 'travel', 'You have one free day in your city with a visitor. Where do you take them?', 'Morning, afternoon and evening.')
on conflict (ref) do nothing;

select pg_temp.patch('private.official_post(text)', $a$where o.kind = _turn and (s.ref$a$,
  $b$where o.kind = _turn and (o.room is null or exists (select 1 from public.communities c where c.slug = o.room and c.status = 'active')) and (s.ref$b$);
select pg_temp.patch('private.official_post(text)', $a$insert into public.transmissions (author_id, content, link_url, post_type, visibility)
      values (author, n.body, url, case when n.options is not null then 'poll' when url is null then 'text' else 'link' end, 'public') returning id into tid;$a$,
  $b$insert into public.transmissions (author_id, content, link_url, post_type, visibility, title, community_id)
      values (author, n.body, url, case when n.options is not null then 'poll' when url is null then 'text' else 'link' end, 'public',
              case when n.room is not null then n.title end, (select c.id from public.communities c where c.slug = n.room and c.status = 'active')) returning id into tid;$b$);

-- The first question opens now, only where nobody has posted yet.
with opened as (
  select n.ref, n.title, n.body, c.id as community_id, p.id as author_id, gen_random_uuid() as id
    from private.official_notes n join public.communities c on c.slug = n.room and c.status = 'active'
    join private.official_pages o on o.handle = 'alienbook' join public.profiles p on p.id = o.id
   where n.ref like 'room-%-1' and not exists (select 1 from public.guide_shares s where s.ref = 'note:' || n.ref)
     and not exists (select 1 from public.transmissions t where t.community_id = c.id and t.parent_id is null and t.deleted_at is null)
), posted as (
  insert into public.transmissions (id, author_id, community_id, title, content, post_type, visibility)
  select id, author_id, community_id, title, body, 'text', 'public' from opened returning id
)
insert into public.guide_shares (ref, transmission_id) select 'note:' || o.ref, o.id from opened o join posted using (id);
