-- Every World, the week: which kind of being holds each neighborhood, and the tower that all players build together.
-- Only sums are kept for good. What one player did is kept for today and yesterday, so that nobody counts for more than 150 a day.

create table if not exists private.world_turf (
  week date not null, hood text not null check (hood ~ '^[a-z]{3,12}$'), being text not null check (being ~ '^[a-z_]{3,16}$'),
  points int not null default 0 check (points >= 0), primary key (week, hood, being)
);
create table if not exists private.world_did (
  user_id uuid not null references public.profiles(id) on delete cascade, day date not null, points int not null default 0 check (points between 0 and 150), primary key (user_id, day)
);
alter table private.world_turf enable row level security;
alter table private.world_did enable row level security;
revoke all on private.world_turf, private.world_did from public, anon, authenticated;

create or replace function private.world_monday() returns date language sql stable set search_path = '' as $$ select date_trunc('week', now() at time zone 'utc')::date $$;

/** This week so far, who leads each neighborhood, and the weeks that reached the goal. Sums only, no names. */
create or replace function public.world_week() returns jsonb language sql stable security definer set search_path = '' as $$
  with w as (select private.world_monday() d),
  r as (select t.hood, t.being, t.points, row_number() over (partition by t.hood order by t.points desc, t.being) n from private.world_turf t, w where t.week = w.d and t.points > 0),
  f as (select t.week, sum(t.points)::int total from private.world_turf t, w where t.week < w.d group by t.week having sum(t.points) >= 500 order by t.week)
  select jsonb_build_object(
    'week', w.d, 'total', (select coalesce(sum(r.points), 0) from r),
    'mine', coalesce((select d.points from private.world_did d where d.user_id = (select auth.uid()) and d.day = (now() at time zone 'utc')::date), 0),
    'hoods', (select coalesce(jsonb_object_agg(a.hood, jsonb_build_object('being', a.being, 'points', a.points, 'next', b.being, 'behind', a.points - coalesce(b.points, 0))), '{}'::jsonb) from r a left join r b on b.hood = a.hood and b.n = 2 where a.n = 1),
    'floors', (select coalesce(jsonb_agg(jsonb_build_object('week', f.week, 'total', f.total) order by f.week), '[]'::jsonb) from f))
  from w
$$;

/** Adds what a player did since the last time: points for each neighborhood. Gives the week back. */
create or replace function public.world_push(_being text, _points jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); today date := (now() at time zone 'utc')::date; had int; room int; r record; n int;
begin
  if _being is null or _being not in ('grey', 'human', 'reptilian', 'nordic', 'pleiadian', 'blue_avian', 'mantis', 'tall_white', 'arcturian', 'sirian', 'andromedan', 'lyran', 'felinoid', 'orion', 'draconian', 'insectoid', 'yahyel', 'essassani', 'hybrid', 'aquatic', 'time_traveler', 'interdimensional', 'anunnaki', 'hathor', 'venusian', 'agarthan', 'lemurian', 'atlantean', 'starseed') or _points is null or jsonb_typeof(_points) <> 'object' or length(_points::text) > 600 then raise exception 'bad points' using errcode = '22023'; end if;
  insert into private.world_did (user_id, day) values (v, today) on conflict do nothing;
  select d.points into had from private.world_did d where d.user_id = v and d.day = today for update;
  delete from private.world_did d where d.user_id = v and d.day < today - 1;
  room := 150 - had;
  for r in select e.key, e.value from jsonb_each(_points) e order by e.key loop
    if r.key not in ('strip', 'downtown', 'southend', 'spaceport', 'lakeside', 'desert', 'timessquare', 'midtown', 'lowertown', 'bridge', 'ferry', 'northbeach', 'lagoon', 'twinpeaks', 'goldengate', 'beyond')
       or jsonb_typeof(r.value) <> 'number' then raise exception 'bad points' using errcode = '22023'; end if;
    n := least(room, 40, greatest(0, floor((r.value #>> '{}')::numeric)))::int;
    if n > 0 then
      insert into private.world_turf as t (week, hood, being, points) values (private.world_monday(), r.key, _being, n) on conflict (week, hood, being) do update set points = t.points + excluded.points;
      room := room - n;
    end if;
  end loop;
  update private.world_did d set points = 150 - room where d.user_id = v and d.day = today;
  return public.world_week();
end $$;

revoke all on function private.world_monday(), public.world_week(), public.world_push(text, jsonb) from public, anon, authenticated;
grant execute on function public.world_week() to anon, authenticated;
grant execute on function public.world_push(text, jsonb) to authenticated;
