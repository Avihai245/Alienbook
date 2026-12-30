-- Paid memberships: the plans and their quotas, the Verified mark, and the billing record behind public.memberships.
--   * public.memberships and private.member_tier(uuid) come from 20261230120000_ali_agent (who is a member, and until when).
--     The Ali limits per tier live there too (app_settings limits.ali_*).
--     This file adds what a tier gives. Every quota is enforced here, in Postgres; the browser only displays it.
--   * Stripe is reached only from the Edge Function `membership`, which writes through the service-role functions below.
--   * app_settings 'membership.sales': "off" (waitlist), "test" (admins only, Stripe test mode), "open" (everyone).
-- Rollback: supabase/rollback/20261230130000_membership_plans.down.sql

-- ───────────────────────────── plans ─────────────────────────────
-- Not exposed over the API: read through membership_catalog(). Prices are in cents of `currency`.
create table if not exists private.membership_plans (
  tier text primary key check (tier in ('plus', 'premium', 'authority')),
  position smallint not null unique,
  name text not null,
  tagline text not null,
  popular boolean not null default false,
  currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  month_cents integer not null check (month_cents between 100 and 100000),
  year_cents integer not null check (year_cents between 100 and 1000000),
  mark text not null default 'blue' check (mark in ('blue', 'gold')),
  post_chars integer not null check (post_chars between 2200 and 25000),
  edit_hours integer not null check (edit_hours between 24 and 8760),
  scheduled_posts integer not null check (scheduled_posts between 50 and 5000),
  portraits_per_day integer not null check (portraits_per_day between 3 and 200),
  credits_per_month integer not null check (credits_per_month between 0 and 100000),
  reach_pct integer not null check (reach_pct between 0 and 100),
  support_priority smallint check (support_priority between 1 and 4)
);
revoke all on private.membership_plans from public, anon, authenticated;
insert into private.membership_plans
  (tier, position, name, tagline, popular, month_cents, year_cents, mark, post_chars, edit_hours, scheduled_posts, portraits_per_day, credits_per_month, reach_pct, support_priority) values
  ('plus',      1, 'Plus',      'Get verified and go further',  false,  499,  4788, 'blue',  4000,  72,  100, 10,  500, 10, null),
  ('premium',   2, 'Premium',   'Ali at full power',            true,  1199, 11388, 'blue', 10000, 168,  250, 20, 1500, 25, 2),
  ('authority', 3, 'Authority', 'For creators and businesses',  false, 3900, 38400, 'gold', 25000, 720, 1000, 50, 5000, 40, 2)
on conflict (tier) do nothing;

insert into public.app_settings (key, value, is_public, description) values
  ('membership.sales', '"off"', true, 'Membership sales: "off" (waitlist only), "test" (admins only, Stripe test mode) or "open" (everyone, needs a live Stripe key)')
on conflict (key) do nothing;

-- Ali quotas a plan can pay for. A request costs about 1.5 cents and a picture about 5: at the numbers of 20261230120000 a
-- Premium member who used a quarter of the quota already cost almost the whole price. A number staff changed since is left alone.
update public.app_settings a set value = v.now::jsonb, updated_at = now()
  from (values ('limits.ali_per_day_plus', '25', '10'), ('limits.ali_per_day_premium', '75', '30'), ('limits.ali_per_day_authority', '200', '100'),
               ('limits.ali_images_per_day_plus', '3', '2'), ('limits.ali_images_per_day_premium', '10', '5'), ('limits.ali_images_per_day_authority', '25', '15')) v(key, was, now)
 where a.key = v.key and a.value = v.was::jsonb;

-- A member's quota, or the free value. Never lower than the free value, whatever staff set it to.
create or replace function private.member_limit(_uid uuid, _perk text, _free integer) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(_free, coalesce((
    select case _perk when 'post_chars' then p.post_chars when 'edit_hours' then p.edit_hours when 'scheduled_posts' then p.scheduled_posts
                      when 'portraits_per_day' then p.portraits_per_day end
      from private.membership_plans p where p.tier = private.member_tier(_uid)), _free));
$$;
revoke all on function private.member_limit(uuid, text, integer) from public, anon;
grant execute on function private.member_limit(uuid, text, integer) to authenticated, service_role;   -- the edit trigger runs as its caller

create or replace function private.verified_mark(_uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select p.mark from private.membership_plans p where p.tier = private.member_tier(_uid);
$$;
revoke all on function private.verified_mark(uuid) from public, anon, authenticated;

create or replace function private.member_reach(_uid uuid) returns double precision
language sql stable security definer set search_path = '' as $$
  select 1 + coalesce((select p.reach_pct from private.membership_plans p where p.tier = private.member_tier(_uid)), 0) / 100.0;
$$;
revoke all on function private.member_reach(uuid) from public, anon, authenticated;

-- ───────────────────────────── billing record ─────────────────────────────
-- One row per being who ever opened a checkout. No foreign key on purpose: if an account disappears while Stripe still
-- has a subscription for it, the next Stripe event finds this row, sees no profile, and the subscription is cancelled.
create table if not exists private.membership_billing (
  user_id uuid primary key,
  livemode boolean not null,
  customer_id text not null unique check (customer_id ~ '^cus_'),
  subscription_id text unique,
  billing_interval text check (billing_interval in ('month', 'year')),
  cancel_at timestamptz,
  updated_at timestamptz not null default now()
);
revoke all on private.membership_billing from public, anon, authenticated;

-- Everything the Edge Function needs to know about one being. Service role only.
create or replace function public.membership_billing(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'sales', coalesce((select value #>> '{}' from public.app_settings where key = 'membership.sales'), 'off'),
    'admin', private.has_role(_uid, array['super_admin', 'admin']),
    'active', private.is_active_user(_uid),
    'email', (select u.email from auth.users u where u.id = _uid),
    'handle', (select p.handle from public.profiles p where p.id = _uid),
    'tier', private.member_tier(_uid),
    'billing', (select to_jsonb(b) - 'user_id' from private.membership_billing b where b.user_id = _uid),
    'plans', (select jsonb_agg(jsonb_build_object('tier', p.tier, 'name', p.name, 'currency', p.currency, 'month', p.month_cents, 'year', p.year_cents) order by p.position)
                from private.membership_plans p));
$$;

create or replace function public.membership_set_customer(_uid uuid, _customer text, _livemode boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.membership_billing as b (user_id, livemode, customer_id) values (_uid, _livemode, _customer)
  on conflict (user_id) do update set livemode = excluded.livemode, customer_id = excluded.customer_id, updated_at = now(),
    -- another customer (a move from test mode to live): the old subscription no longer belongs to this row
    subscription_id = case when b.customer_id = excluded.customer_id then b.subscription_id end,
    billing_interval = case when b.customer_id = excluded.customer_id then b.billing_interval end,
    cancel_at = case when b.customer_id = excluded.customer_id then b.cancel_at end;
end $$;

-- Writes the current state of one Stripe subscription. The Edge Function always reads the subscription from Stripe
-- first, so late, repeated or reordered events all end in the same state.
-- Returns 'ok'; 'ignored' (an old or never-paid subscription); 'duplicate' (a second live one); 'orphan' (no such account).
create or replace function public.membership_sync(_customer text, _subscription text, _tier text, _status text,
  _period_end timestamptz, _cancel_at timestamptz, _interval text) returns text
language plpgsql security definer set search_path = '' as $$
declare b private.membership_billing; live boolean := _status in ('active', 'trialing', 'past_due'); had_live boolean;
begin
  select * into b from private.membership_billing where customer_id = _customer for update;
  if not found then return 'ignored'; end if;
  if not exists (select 1 from public.profiles where id = b.user_id) then return 'orphan'; end if;
  if b.subscription_id is distinct from _subscription then
    if not live then return 'ignored'; end if;
    had_live := b.subscription_id is not null and exists (
      select 1 from public.memberships m where m.user_id = b.user_id and m.status in ('active', 'trialing', 'past_due'));
    if had_live then return 'duplicate'; end if;
  end if;
  if live and not exists (select 1 from private.membership_plans where tier = _tier) then raise exception 'unknown plan' using errcode = '22023'; end if;

  update private.membership_billing set subscription_id = _subscription, billing_interval = _interval, cancel_at = _cancel_at, updated_at = now() where user_id = b.user_id;
  if live then
    insert into public.memberships (user_id, tier, status, current_period_end, updated_at) values (b.user_id, _tier, _status, _period_end, now())
    on conflict (user_id) do update set tier = excluded.tier, status = excluded.status, current_period_end = excluded.current_period_end, updated_at = now();
    perform private.member_credits(b.user_id);
  else
    update public.memberships set status = 'canceled', updated_at = now() where user_id = b.user_id;
  end if;
  return 'ok';
end $$;
revoke all on function public.membership_billing(uuid), public.membership_set_customer(uuid, text, boolean),
  public.membership_sync(text, text, text, text, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.membership_billing(uuid), public.membership_set_customer(uuid, text, boolean),
  public.membership_sync(text, text, text, text, timestamptz, timestamptz, text) to service_role;

-- ───────────────────────────── monthly credits ─────────────────────────────
alter table public.credit_ledger drop constraint if exists credit_ledger_reason_check;
alter table public.credit_ledger add constraint credit_ledger_reason_check
  check (reason in ('welcome','karma','daily','portrait','scene','refund','purchase','grant','membership'));

-- One grant a month per member (yearly members too). Leaving and joining again in the same month gives nothing extra.
create or replace function private.member_credits(_uid uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('member_credits', 0));
  insert into public.credit_ledger (user_id, delta, reason)
  select m.user_id, p.credits_per_month, 'membership'
    from public.memberships m join private.membership_plans p on p.tier = private.member_tier(m.user_id)
   where (_uid is null or m.user_id = _uid) and p.credits_per_month > 0 and m.status in ('active', 'trialing')
     and not exists (select 1 from public.credit_ledger l where l.user_id = m.user_id and l.reason = 'membership' and l.created_at > now() - interval '1 month');
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function private.member_credits(uuid) from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-member-credits';
select cron.schedule('alienbook-member-credits', '37 * * * *', 'select private.member_credits()');

-- The waitlist's promise: when sales open, everyone on it is told once.
create or replace function private.membership_opened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.value #>> '{}' = 'open' and old.value #>> '{}' is distinct from 'open' then
    perform private.notify(w.user_id, null, 'system', 'account', null,
      jsonb_build_object('event', 'membership_open', 'text', 'Alienbook memberships are open. Choose your plan and get the check.', 'href', '/membership'), 'membership_open')
      from (select distinct user_id from public.membership_waitlist) w where private.member_tier(w.user_id) is null;
  end if;
  return null;
end $$;
revoke all on function private.membership_opened() from public, anon, authenticated;
drop trigger if exists app_settings_membership_opened on public.app_settings;
create trigger app_settings_membership_opened after update on public.app_settings for each row
  when (new.key = 'membership.sales') execute function private.membership_opened();

-- ───────────────────────────── what the site reads ─────────────────────────────
create or replace function public.membership_catalog() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'on_sale', s.v = 'open' or (s.v = 'test' and private.has_role((select auth.uid()), array['super_admin', 'admin'])),
    'test', s.v = 'test',
    'free', jsonb_build_object('ali_per_day', private.setting_int('limits.ali_per_day', 2), 'ali_images_per_day', private.setting_int('limits.ali_images_per_day', 1), 'post_chars', private.setting_int('content.max_post_chars', 2200),
      'edit_hours', private.setting_int('content.edit_window_hours', 24), 'scheduled_posts', 50,
      'portraits_per_day', private.setting_int('limits.portraits_per_day', 3), 'credits_per_month', 0, 'reach_pct', 0, 'priority_support', false),
    'plans', (select jsonb_agg(jsonb_build_object('tier', p.tier, 'name', p.name, 'tagline', p.tagline, 'popular', p.popular, 'currency', p.currency,
        'month_cents', p.month_cents, 'year_cents', p.year_cents, 'mark', p.mark,
        'perks', jsonb_build_object('ali_per_day', private.setting_int('limits.ali_per_day_' || p.tier, 0), 'ali_images_per_day', private.setting_int('limits.ali_images_per_day_' || p.tier, 0), 'post_chars', p.post_chars, 'edit_hours', p.edit_hours,
          'scheduled_posts', p.scheduled_posts, 'portraits_per_day', p.portraits_per_day, 'credits_per_month', p.credits_per_month,
          'reach_pct', p.reach_pct, 'priority_support', p.support_priority is not null)) order by p.position) from private.membership_plans p))
    from (select coalesce((select value #>> '{}' from public.app_settings where key = 'membership.sales'), 'off') as v) s;
$$;
revoke all on function public.membership_catalog() from public;
grant execute on function public.membership_catalog() to anon, authenticated;

-- The caller's own membership and quotas (null tier: free account).
create or replace function private.membership_json(_uid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tier', private.member_tier(_uid), 'status', m.status, 'current_period_end', m.current_period_end,
    'cancel_at', b.cancel_at, 'interval', b.billing_interval, 'managed', b.subscription_id is not null,
    'post_chars', private.member_limit(_uid, 'post_chars', private.setting_int('content.max_post_chars', 2200)),
    'edit_hours', private.member_limit(_uid, 'edit_hours', private.setting_int('content.edit_window_hours', 24)))
    from (select _uid as id) x left join public.memberships m on m.user_id = x.id left join private.membership_billing b on b.user_id = x.id;
$$;
revoke all on function private.membership_json(uuid) from public, anon, authenticated;
create or replace function public.my_membership() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is null then null else private.membership_json((select auth.uid())) end;
$$;
revoke all on function public.my_membership() from public, anon;
grant execute on function public.my_membership() to authenticated;

-- ───────────────────────────── the mark and the quotas, where they apply ─────────────────────────────
create or replace function private.profile_json(p public.profiles) returns jsonb
language sql stable set search_path = '' as $$
  select case when p.id is null then null else jsonb_build_object(
    'id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'species', p.species, 'aura_color', p.aura_color,
    'dimension_tier', p.dimension_tier, 'rank', p.rank, 'bio', p.bio, 'frequency', p.frequency, 'mission', p.mission,
    'profile_link', p.profile_link, 'links', p.links, 'avatar_url', p.avatar_url, 'banner_url', p.banner_url,
    'location', p.location, 'is_demo', p.is_demo, 'is_protected', p.is_protected, 'verified', private.verified_mark(p.id),
    'account_status', case when p.account_status = 'suspended' and p.suspended_until < now() then 'active' else p.account_status end,
    'followers_count', p.followers_count, 'following_count', p.following_count, 'posts_count', p.posts_count,
    'created_at', p.created_at) end;
$$;

alter table public.transmissions drop constraint if exists transmissions_content_check;
alter table public.transmissions add constraint transmissions_content_check check (char_length(content) <= 25000);
alter table public.scheduled_transmissions drop constraint if exists scheduled_transmissions_content_check;
alter table public.scheduled_transmissions add constraint scheduled_transmissions_content_check check (char_length(content) <= 25000);

-- One-line changes inside long functions: the current definition is read and edited in place, so nothing else in them can
-- drift. Stops the migration if the expected text is not there exactly once. Safe to run twice.
create or replace function pg_temp.patch(_fn regproc, _from text, _to text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn);
begin
  if position(_to in d) > 0 then return; end if;
  if (length(d) - length(replace(d, _from, ''))) / length(_from) <> 1 then raise exception 'patch %: expected text not found exactly once: %', _fn, _from; end if;
  execute replace(d, _from, _to);
end $$;
select pg_temp.patch('private.transmissions_before_insert', $a$private.setting_int('content.max_post_chars', 2200)$a$, $b$private.member_limit(new.author_id, 'post_chars', private.setting_int('content.max_post_chars', 2200))$b$);
select pg_temp.patch('private.transmissions_before_update', $a$private.setting_int('content.max_post_chars', 2200)$a$, $b$private.member_limit(old.author_id, 'post_chars', private.setting_int('content.max_post_chars', 2200))$b$);
select pg_temp.patch('private.transmissions_before_update', $a$private.setting_int('content.edit_window_hours', 24)$a$, $b$private.member_limit(old.author_id, 'edit_hours', private.setting_int('content.edit_window_hours', 24))$b$);
select pg_temp.patch('public.schedule_transmission', $a$private.setting_int('content.max_post_chars', 2200)$a$, $b$private.member_limit(v, 'post_chars', private.setting_int('content.max_post_chars', 2200))$b$);
select pg_temp.patch('public.schedule_transmission', $a$private.rate_limit('scheduled transmissions', n, 50)$a$, $b$private.rate_limit('scheduled transmissions', n, private.member_limit(v, 'scheduled_posts', 50))$b$);
select pg_temp.patch('public.portrait_claim', $a$private.setting_int('limits.portraits_per_day', 3)$a$, $b$private.member_limit(_uid, 'portraits_per_day', private.setting_int('limits.portraits_per_day', 3))$b$);
select pg_temp.patch('public.portrait_quota', $a$private.setting_int('limits.portraits_per_day', 3)$a$, $b$private.member_limit((select auth.uid()), 'portraits_per_day', private.setting_int('limits.portraits_per_day', 3))$b$);
-- Reach: the plan's percentage multiplies the author factor of the For you ranking. Reach reduced by staff is multiplied too, so it stays reduced.
select pg_temp.patch('private.post_signals', $a$coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1)::real$a$,
  $b$(coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1) * private.member_reach(t.author_id))::real$b$);
select pg_temp.patch('public.support_create_ticket', $a$case when cat = 'safety' then 2 else 3 end$a$,
  $b$case when cat = 'safety' then 2 else coalesce((select p.support_priority from private.membership_plans p where p.tier = private.member_tier(v)), 3) end$b$);
select pg_temp.patch('public.get_my_profile', $a$return private.profile_json(p) || jsonb_build_object($a$, $b$return private.profile_json(p) || jsonb_build_object('membership', private.membership_json(v)) || jsonb_build_object($b$);
select pg_temp.patch('public.export_my_data', $a$    'membership_waitlist', $a$, $b$    'membership', (select to_jsonb(m) - 'user_id' from public.memberships m where m.user_id = v),
    'membership_waitlist', $b$);
