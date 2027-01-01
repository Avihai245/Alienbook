-- Reasons to come back, kept honest:
--   1. a streak that forgives one missed day a week
--   2. the Daily Signal: one result per being per day, shown to the people who follow them
--   3. phone notifications for replies, likes and follows (not only chat), and a daily reminder for those who ask
-- The push itself stays EMPTY: Google, Apple and Mozilla still learn only that something arrived.

-- 1) Streak ------------------------------------------------------------------------------------------------------------
-- Days in a row with any learning, listening or play. One missed day is forgiven when the seven days before it had no
-- other miss. The missed day itself is not counted.
create or replace function private.learning_streak(_uid uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
declare d date; prev date; rest date; n int := 0; today date := (now() at time zone 'utc')::date;
begin
  for d in select distinct (e.created_at at time zone 'utc')::date x from public.learning_events e where e.user_id = _uid and e.created_at > now() - interval '800 days' order by x loop
    if prev is not null and d = prev + 1 then n := n + 1;
    elsif prev is not null and d = prev + 2 and (rest is null or (d - 1) - rest >= 7) then n := n + 1; rest := d - 1;
    else n := 1; rest := null; end if;
    prev := d;
  end loop;
  if prev is null then return 0; end if;
  if prev >= today - 1 then return n; end if;
  if prev = today - 2 and (rest is null or (today - 1) - rest >= 7) then return n; end if;   -- yesterday was missed, today can still save it
  return 0;
end $$;
revoke all on function private.learning_streak(uuid) from public, anon, authenticated;

create or replace function public.my_learning() returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid)
  select jsonb_build_object(
    'streak', private.learning_streak((select uid from me)),
    'today', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid and created_at >= date_trunc('day', now())), 0),
    'total', coalesce((select sum(points) from public.learning_events, me where user_id = me.uid), 0),
    'done', coalesce((select jsonb_agg(ref || '|' || kind) from (select ref, kind from public.learning_events, me where user_id = me.uid order by created_at desc limit 800) x), '[]'::jsonb)
  );
$$;
create or replace function public.learning_public(_handle text) returns jsonb language sql stable security definer set search_path = '' as $$
  with u as (select id from public.profiles where lower(handle) = lower(btrim(_handle, '@ ')) limit 1)
  select case when not exists (select 1 from u) then null else jsonb_build_object(
    'streak', private.learning_streak((select id from u)),
    'pieces', (select count(*) from public.learning_events e, u where e.user_id = u.id and e.kind = 'read'),
    'karma', (select coalesce(sum(points), 0) from public.learning_events e, u where e.user_id = u.id)) end;
$$;

-- 2) The Daily Signal --------------------------------------------------------------------------------------------------
-- The puzzle is the same for everyone and comes with the page, so the result is a friendly one, not a ranking. `rows` is
-- one group of five per try, in order: 1 = that event was in its place.
create table if not exists public.daily_signals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  rows text not null check (rows ~ '^[01]{5}(,[01]{5}){0,2}$'),
  tries smallint not null check (tries between 1 and 3),
  solved boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists daily_signals_day on public.daily_signals (day) where solved;
alter table public.daily_signals enable row level security;
drop policy if exists daily_signals_own on public.daily_signals;
create policy daily_signals_own on public.daily_signals for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.daily_signals from anon, authenticated;
grant select on public.daily_signals to authenticated;

create table if not exists public.push_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  social boolean not null default true,
  daily boolean not null default false,
  hour smallint not null default 19 check (hour between 0 and 23),
  tz text not null default 'UTC',
  last_daily date,
  unanswered smallint not null default 0      -- reminders since they last played; at five the reminders stop by themselves
);
alter table public.push_preferences enable row level security;
revoke all on public.push_preferences from anon, authenticated;

-- What the page shows once today's Signal is done: my result, the people I follow who played, how many solved it.
create or replace function public.signal_today() returns jsonb language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) uid), t as (select (now() at time zone 'utc')::date d)
  select jsonb_build_object(
    'day', (select d from t),
    'me', (select s.rows from public.daily_signals s, me, t where s.user_id = me.uid and s.day = t.d),
    'solved', (select count(*) from public.daily_signals s join public.profiles p on p.id = s.user_id, t where s.day = t.d and s.solved and not p.is_demo and p.account_status = 'active'),
    'friends', coalesce((select jsonb_agg(x.j order by x.solved desc, x.tries, x.created_at) from (
      select jsonb_build_object('being', private.pj(s.user_id), 'tries', s.tries, 'solved', s.solved) j, s.solved, s.tries, s.created_at
        from public.follows f join me on f.follower_id = me.uid join public.daily_signals s on s.user_id = f.following_id join t on s.day = t.d
        join public.profiles p on p.id = s.user_id
       where p.account_status = 'active' and not private.is_blocked_pair(me.uid, s.user_id)
       order by s.solved desc, s.tries, s.created_at limit 30) x), '[]'::jsonb));
$$;
revoke all on function public.signal_today() from public;
grant execute on function public.signal_today() to anon, authenticated;

-- One result a day, the first one stands. Counts for the streak and earns 3 karma inside the same 30-a-day cap.
create or replace function public.save_signal(_day date, _rows text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); g text[]; n int; ok boolean; pts int; today int; inserted boolean := false;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if not private.is_active_user(uid) then raise exception 'account is not active' using errcode = '42501'; end if;
  if _day is distinct from (now() at time zone 'utc')::date then raise exception 'that Signal has ended' using errcode = '22023'; end if;
  if _rows is null or _rows !~ '^[01]{5}(,[01]{5}){0,2}$' then raise exception 'bad result' using errcode = '22023'; end if;
  g := string_to_array(_rows, ','); n := cardinality(g); ok := g[n] = '11111';
  if (not ok and n < 3) or array_position(g, '11111') < n then raise exception 'bad result' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('learning:' || uid::text, 0));
  insert into public.daily_signals (user_id, day, rows, tries, solved) values (uid, _day, _rows, n, ok)
    on conflict do nothing returning true into inserted;
  if inserted then
    select coalesce(sum(points), 0) into today from public.learning_events where user_id = uid and created_at >= date_trunc('day', now());
    pts := greatest(0, least(3, 30 - today));
    insert into public.learning_events (user_id, ref, kind, points) values (uid, 'practice:signal-' || to_char(_day, 'YYYYMMDD'), 'practice', pts) on conflict do nothing;
    update public.push_preferences set unanswered = 0 where user_id = uid;
  end if;
  return public.my_learning() || jsonb_build_object('awarded', case when inserted then pts else 0 end, 'new', coalesce(inserted, false));
end $$;
revoke all on function public.save_signal(date, text) from public, anon;
grant execute on function public.save_signal(date, text) to authenticated;

-- 3) Notifications on the phone ----------------------------------------------------------------------------------------
create or replace function public.my_push_prefs() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('social', social, 'daily', daily, 'hour', hour) from public.push_preferences where user_id = (select auth.uid())),
                  jsonb_build_object('social', true, 'daily', false, 'hour', 19));
$$;
create or replace function public.set_push_prefs(_social boolean default null, _daily boolean default null, _hour int default null, _tz text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); z text;
begin
  if uid is null then raise exception 'auth required' using errcode = '28000'; end if;
  if _hour is not null and _hour not between 0 and 23 then raise exception 'bad hour' using errcode = '22023'; end if;
  select name into z from pg_catalog.pg_timezone_names where name = _tz;      -- an unknown zone keeps the one we have
  insert into public.push_preferences as p (user_id, social, daily, hour, tz)
  values (uid, coalesce(_social, true), coalesce(_daily, false), coalesce(_hour, 19), coalesce(z, 'UTC'))
  on conflict (user_id) do update set social = coalesce(_social, p.social), daily = coalesce(_daily, p.daily),
    hour = coalesce(_hour, p.hour), tz = coalesce(z, p.tz), unanswered = case when _daily then 0 else p.unanswered end;
  return public.my_push_prefs();
end $$;
revoke all on function public.my_push_prefs(), public.set_push_prefs(boolean, boolean, int, text) from public, anon;
grant execute on function public.my_push_prefs(), public.set_push_prefs(boolean, boolean, int, text) to authenticated;

-- What the last push to a device was about. The service worker asks with the device's own push address, which only that
-- browser, its maker and we know, and gets one word and a number back: never a name or a text.
alter table public.push_subscriptions add column if not exists pending text check (pending in ('chat', 'social', 'daily'));
alter table public.push_subscriptions add column if not exists last_social_at timestamptz;
create or replace function public.push_peek(_endpoint text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('kind', s.pending, 'count', case when s.pending = 'social' then
      (select count(*) from public.notifications n where n.user_id = s.user_id and n.is_head and n.read = false and n.type not in ('message', 'message_request')) end)
    from public.push_subscriptions s where s.endpoint = _endpoint and s.pending is not null and char_length(_endpoint) between 40 and 1000;
$$;
revoke all on function public.push_peek(text) from public;
grant execute on function public.push_peek(text) to anon, authenticated;

do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('public.push_targets(uuid,uuid)'::regprocedure);
  if position('pending = ''chat''' in d) = 0 then
    n := replace(d, 'set last_push_at = now()', 'set last_push_at = now(), pending = ''chat''');
    if n = d then raise exception 'push_targets changed: patch does not apply'; end if;
    execute n;
  end if;
end $do$;

-- Server side of the push function for everything that is not chat (service_role only).
create or replace function public.push_targets_for(_users uuid[], _kind text) returns text[]
language plpgsql security definer set search_path = '' as $$
declare out text[];
begin
  if _kind is null or _kind not in ('social', 'daily') then raise exception 'bad kind' using errcode = '22023'; end if;
  with hit as (update public.push_subscriptions set pending = _kind where user_id = any (_users) returning endpoint)
  select array_agg(endpoint) into out from hit;
  return coalesce(out, '{}');
end $$;
revoke all on function public.push_targets_for(uuid[], text) from public, anon, authenticated;
grant execute on function public.push_targets_for(uuid[], text) to service_role;

create or replace function private.push_users(_users uuid[], _kind text) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/push', headers := private.cron_headers() || '{"Content-Type":"application/json"}'::jsonb,
                       body := jsonb_build_object('users', to_jsonb(_users), 'kind', _kind), timeout_milliseconds := 30000);
$$;
revoke all on function private.push_users(uuid[], text) from public, anon, authenticated;

-- At most one every five minutes: a post that takes off is one line on the phone, not a hundred.
create or replace function private.push_notification() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.read or new.type in ('message', 'message_request') then return null; end if;     -- chat has its own push
  if exists (select 1 from public.push_preferences where user_id = new.user_id and not social) then return null; end if;
  update public.push_subscriptions set last_social_at = now() where user_id = new.user_id and (last_social_at is null or last_social_at < now() - interval '5 minutes');
  if found then perform private.push_users(array[new.user_id], 'social'); end if;
  return null;
exception when others then return null;   -- the notification is in the app whether or not the push goes out
end $$;
revoke all on function private.push_notification() from public, anon, authenticated;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert or update of created_at on public.notifications for each row execute function private.push_notification();

-- The daily reminder: only for those who asked, at the hour they chose where they live, never after they played, and it
-- stops by itself after five with no answer.
create or replace function private.push_daily() returns int language plpgsql security definer set search_path = '' as $$
declare u uuid[]; i int;
begin
  with due as (
    update public.push_preferences p set last_daily = (now() at time zone p.tz)::date, unanswered = p.unanswered + 1
     where p.daily and p.unanswered < 5 and extract(hour from now() at time zone p.tz) = p.hour
       and p.last_daily is distinct from (now() at time zone p.tz)::date and private.is_active_user(p.user_id)
       and exists (select 1 from public.push_subscriptions s where s.user_id = p.user_id)
       and not exists (select 1 from public.daily_signals s where s.user_id = p.user_id and s.day = (now() at time zone 'utc')::date)
    returning p.user_id)
  select array_agg(user_id) into u from due;
  for i in 1 .. coalesce(cardinality(u), 0) by 500 loop perform private.push_users(u[i:i + 499], 'daily'); end loop;
  return coalesce(cardinality(u), 0);
end $$;
revoke all on function private.push_daily() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('alienbook-daily-reminder', '4 * * * *', 'select private.push_daily()'); end if;
end $$;
