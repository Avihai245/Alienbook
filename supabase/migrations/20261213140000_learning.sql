-- Learning that counts: quizzes on every brief, "go deeper" links, a daily streak, and karma for learning.
-- Points are small and capped so karma stays hard to climb: reading to the end of a piece is 1, each correct quiz
-- answer is 2 (3 questions), and at most 30 learning points count per day.

alter table public.briefs add column if not exists quiz jsonb;
alter table public.briefs add column if not exists search tsvector
  generated always as (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(left(body, 2000), ''))) stored;
create index if not exists briefs_search on public.briefs using gin (search);

create table if not exists public.learning_events (
  user_id uuid not null references public.profiles(id) on delete cascade,
  ref text not null check (ref ~ '^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$'),
  kind text not null check (kind in ('read', 'quiz')),
  points int not null check (points between 0 and 6),
  score int check (score between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (user_id, ref, kind)
);
create index if not exists learning_events_user_day on public.learning_events (user_id, created_at desc);
alter table public.learning_events enable row level security;
drop policy if exists learning_events_own on public.learning_events;
create policy learning_events_own on public.learning_events for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.learning_events from anon, authenticated;

-- Record that the caller finished reading (kind 'read') or answered a quiz (kind 'quiz', score 0-3).
-- Once per piece and kind; points beyond today's cap are stored as 0.
create or replace function public.record_learning(_ref text, _kind text, _score int default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); pts int; today int; inserted boolean := false;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if _kind not in ('read', 'quiz') then raise exception 'bad kind'; end if;
  if _ref !~ '^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$' then raise exception 'bad ref'; end if;
  if split_part(_ref, ':', 1) in ('wire', 'archive', 'timeline') and not exists (select 1 from public.briefs where ref = _ref and status = 'done') then
    raise exception 'unknown piece';
  end if;
  pts := case when _kind = 'read' then 1 else 2 * greatest(0, least(coalesce(_score, 0), 3)) end;
  select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
  pts := greatest(0, least(pts, 30 - today));
  insert into public.learning_events (user_id, ref, kind, points, score)
  values (uid, _ref, _kind, pts, case when _kind = 'quiz' then greatest(0, least(coalesce(_score, 0), 3)) end)
  on conflict do nothing returning true into inserted;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $$;
revoke all on function public.record_learning(text, text, int) from public, anon;
grant execute on function public.record_learning(text, text, int) to authenticated;

-- The caller's learning state: streak (consecutive days with any learning, ending today or yesterday),
-- today's points, total points, and what they have finished recently.
create or replace function public.my_learning() returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid),
  days as (select distinct (created_at at time zone 'utc')::date d from public.learning_events, me where user_id = me.uid),
  run as (
    select d, d - (row_number() over (order by d))::int grp from days
  ),
  streaks as (select grp, max(d) last_day, count(*) len from run group by grp)
  select jsonb_build_object(
    'streak', coalesce((select len from streaks where last_day >= (now() at time zone 'utc')::date - 1 order by last_day desc limit 1), 0),
    'today', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid and created_at >= date_trunc('day', now())), 0),
    'total', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid), 0),
    'done', coalesce((select jsonb_agg(ref || '|' || kind) from (select ref, kind from public.learning_events, me where user_id = me.uid order by created_at desc limit 800) x), '[]'::jsonb)
  );
$$;
revoke all on function public.my_learning() from public, anon;
grant execute on function public.my_learning() to authenticated;

-- "Go deeper": finished briefs most related to this one (full-text match on its title and summary).
create or replace function public.related_briefs(_ref text, _n int default 3) returns jsonb language sql stable security definer set search_path = '' as $$
  with words as (
    select distinct w from public.briefs b, regexp_split_to_table(lower(regexp_replace(b.title, '[^A-Za-z0-9 ]', ' ', 'g')), '\s+') w
    where b.ref = _ref and length(w) > 3 and w not in ('with', 'from', 'that', 'this', 'what', 'about', 'after', 'into', 'over', 'they', 'their', 'have', 'will', 'says', 'could', 'would')
  ),
  q as (select to_tsquery('english', coalesce(nullif(string_agg(w, ' | '), ''), 'space')) oq from words)
  select coalesce(jsonb_agg(jsonb_build_object('ref', x.ref, 'kind', x.kind, 'title', x.title, 'summary', x.summary)), '[]'::jsonb)
  from (select b.ref, b.kind, b.title, b.summary from public.briefs b, q
        where b.status = 'done' and b.ref <> _ref and b.kind <> 'lesson' and b.search @@ q.oq
        order by ts_rank(b.search, q.oq) desc, b.updated_at desc limit greatest(1, least(_n, 8))) x;
$$;
grant execute on function public.related_briefs(text, int) to anon, authenticated;

-- Learning now counts toward a being's Frequency (karma), at most 30 points a day as recorded above.
create or replace function private.frequency_karma(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with c as (
    select
      (select count(*) from public.transmissions where author_id = _uid and parent_id is null and deleted_at is null) as posts,
      (select count(*) from public.transmissions where author_id = _uid and parent_id is not null and deleted_at is null) as replies,
      (select count(*) from public.reactions where user_id = _uid and type in ('resonate','activate','transmit')) as given,
      (select count(*) from public.reactions r join public.transmissions t on t.id = r.transmission_id
        where t.author_id = _uid and r.user_id <> _uid and r.type in ('resonate','activate','transmit')) as received,
      (select count(*) from public.transmissions c join public.transmissions p on p.id = c.parent_id
        where p.author_id = _uid and c.author_id is distinct from _uid) as replies_received,
      (select count(*) from public.follows where following_id = _uid) as followers,
      (select coalesce(sum(points), 0) from public.learning_events where user_id = _uid) as learned
  )
  select jsonb_build_object(
    'posts', posts, 'replies', replies, 'given', given, 'received', received, 'replies_received', replies_received, 'followers', followers, 'learned', learned,
    'karma', round(posts * 4 + replies * 2 + given * 1 + received * 0.5 + replies_received * 1 + followers * 2 + learned)::int,
    'given_points', posts * 4 + replies * 2 + given + learned,
    'received_points', round(received * 0.5 + replies_received + followers * 2)::int)
  from c;
$$;
