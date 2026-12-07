-- Credits: every being's balance for AI creations. Welcome grant on sign-up, earned through karma and a daily
-- check-in, spent on portraits and kit photos (refunded if a creation fails). Ledger rows are append-only and
-- written only by SECURITY DEFINER functions; a being reads only their own rows.
create table if not exists public.credit_ledger (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null check (delta <> 0 and abs(delta) <= 100000),
  reason text not null check (reason in ('welcome','karma','daily','portrait','scene','refund','purchase','grant')),
  ref text check (char_length(ref) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_user_time on public.credit_ledger (user_id, created_at desc);
alter table public.credit_ledger enable row level security;
drop policy if exists credit_ledger_own_read on public.credit_ledger;
create policy credit_ledger_own_read on public.credit_ledger for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.credit_ledger from anon, authenticated;

insert into public.app_settings(key, value) values
  ('credits.welcome', '1000'::jsonb), ('credits.daily', '25'::jsonb), ('credits.karma_daily_cap', '200'::jsonb),
  ('credits.cost_portrait', '40'::jsonb), ('credits.cost_scene', '20'::jsonb), ('credits.karma_watermark', to_jsonb(now()))
on conflict (key) do nothing;

create or replace function private.credit_balance(_uid uuid) returns integer language sql stable security definer set search_path to '' as
$$ select coalesce(sum(delta), 0)::int from public.credit_ledger where user_id = _uid $$;

create or replace function public.my_credits() returns jsonb language sql stable security definer set search_path to '' as $$
  select case when (select auth.uid()) is null then null else jsonb_build_object(
    'balance', private.credit_balance((select auth.uid())),
    'daily_claimed', exists (select 1 from public.credit_ledger where user_id = (select auth.uid()) and reason = 'daily' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
    'karma_today', coalesce((select sum(delta) from public.credit_ledger where user_id = (select auth.uid()) and reason = 'karma' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'), 0),
    'costs', jsonb_build_object('portrait', private.setting_int('credits.cost_portrait', 40), 'scene', private.setting_int('credits.cost_scene', 20)),
    'daily', private.setting_int('credits.daily', 25), 'karma_cap', private.setting_int('credits.karma_daily_cap', 200)) end $$;
grant execute on function public.my_credits() to authenticated;

create or replace function public.claim_daily_credits() returns integer language plpgsql security definer set search_path to '' as $$
declare uid uuid := (select auth.uid()); amt int := private.setting_int('credits.daily', 25);
begin
  if uid is null or not private.is_active_user(uid) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('daily:' || uid::text, 0));
  if exists (select 1 from public.credit_ledger where user_id = uid and reason = 'daily' and created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') then
    return private.credit_balance(uid);
  end if;
  insert into public.credit_ledger (user_id, delta, reason) values (uid, amt, 'daily');
  return private.credit_balance(uid);
end $$;
grant execute on function public.claim_daily_credits() to authenticated;

-- Welcome grant for every new (non-Guide) being.
create or replace function private.credits_welcome() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if not coalesce(new.is_demo, false) then
    insert into public.credit_ledger (user_id, delta, reason) values (new.id, private.setting_int('credits.welcome', 1000), 'welcome');
  end if;
  return new;
end $$;
drop trigger if exists profiles_credits_welcome on public.profiles;
create trigger profiles_credits_welcome after insert on public.profiles for each row execute function private.credits_welcome();
insert into public.credit_ledger (user_id, delta, reason)
  select p.id, 1000, 'welcome' from public.profiles p
   where not p.is_demo and not exists (select 1 from public.credit_ledger l where l.user_id = p.id and l.reason = 'welcome');

-- Karma turns into credits: one credit per karma point received from others, capped per day. Runs hourly.
create or replace function private.credit_karma_sweep() returns integer language plpgsql security definer set search_path to '' as $$
declare wm timestamptz := coalesce((select (value #>> '{}')::timestamptz from public.app_settings where key = 'credits.karma_watermark'), now());
        upto timestamptz := now(); cap int := private.setting_int('credits.karma_daily_cap', 200);
        today timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc'; n int := 0;
begin
  with earned as (
    select e.recipient_id uid, round(sum(e.base_points))::int pts
      from public.karma_events e join public.profiles p on p.id = e.recipient_id
     where e.created_at > wm and e.created_at <= upto and not p.is_demo and p.account_status = 'active'
     group by e.recipient_id),
  room as (
    select x.uid, least(x.pts, cap - coalesce((select sum(delta) from public.credit_ledger l where l.user_id = x.uid and l.reason = 'karma' and l.created_at >= today), 0))::int amt
      from earned x),
  ins as (insert into public.credit_ledger (user_id, delta, reason) select uid, amt, 'karma' from room where amt > 0 returning 1)
  select count(*) into n from ins;
  update public.app_settings set value = to_jsonb(upto) where key = 'credits.karma_watermark';
  return n;
end $$;
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-credit-karma';
select cron.schedule('alienbook-credit-karma', '7 * * * *', 'select private.credit_karma_sweep()');

-- Creations cost credits; failures are refunded.
alter table public.portrait_jobs add column if not exists credits_spent integer not null default 0;
drop function if exists public.portrait_claim(uuid, text);
create or replace function public.portrait_claim(_uid uuid, _species text, _kind text default 'portrait')
returns uuid language plpgsql security definer set search_path to '' as $$
declare n bigint; jid uuid; cost int;
begin
  if not private.setting_bool('features.portraits', false) then raise exception 'portraits_disabled' using errcode = 'PT503'; end if;
  if not private.is_active_user(_uid) then raise exception 'account_inactive' using errcode = '42501'; end if;
  if _species is null or _species <> all (enum_range(null::public.species_type)::text[]) then
    raise exception 'invalid species' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('portrait:' || _uid::text, 0));
  select count(*) into n from public.portrait_jobs
   where user_id = _uid and status <> 'failed' and created_at > now() - interval '24 hours';
  perform private.rate_limit('portraits', n, private.setting_int('limits.portraits_per_day', 3));
  cost := case when _kind = 'scene' then private.setting_int('credits.cost_scene', 20) else private.setting_int('credits.cost_portrait', 40) end;
  if private.credit_balance(_uid) < cost then raise exception 'not enough credits' using errcode = 'PT402'; end if;
  insert into public.portrait_jobs (user_id, species, credits_spent) values (_uid, _species, cost) returning id into jid;
  insert into public.credit_ledger (user_id, delta, reason, ref) values (_uid, -cost, case when _kind = 'scene' then 'scene' else 'portrait' end, jid::text);
  return jid;
end $$;
revoke all on function public.portrait_claim(uuid, text, text) from public, anon, authenticated;
grant execute on function public.portrait_claim(uuid, text, text) to service_role;

create or replace function public.portrait_finish(_id uuid, _url text, _error text)
returns void language plpgsql security definer set search_path to '' as $$
declare j public.portrait_jobs;
begin
  update public.portrait_jobs
     set status = case when _url is not null then 'done' else 'failed' end,
         image_url = _url, error = left(_error, 200), finished_at = now()
   where id = _id and status = 'pending'
  returning * into j;
  if j.id is not null and _url is null and j.credits_spent > 0 then
    insert into public.credit_ledger (user_id, delta, reason, ref) values (j.user_id, j.credits_spent, 'refund', j.id::text);
  end if;
end $$;
revoke all on function public.portrait_finish(uuid, text, text) from public, anon, authenticated;
grant execute on function public.portrait_finish(uuid, text, text) to service_role;
