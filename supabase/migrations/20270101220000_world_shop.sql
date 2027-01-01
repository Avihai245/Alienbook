-- Every World shop: how you look, what you drive, and a wallet.
--   * things: suits, hats, back pieces, light, cars and finishes. They change looks only. No ship, upgrade or race can be
--     bought with money, there are no loot boxes, and nothing can be sold, given away or cashed out.
--   * two kinds of credits. Earned credits come from playing (private.world_lives). Bought credits live apart, here, and
--     only this server and Stripe's signed messages change them: a game that is saved late can never lose or make them.
--     Paying takes earned credits first.
--   * app_settings 'world.shop' and 'world.credit_sales': "off", "test" (admins only) or "open". Both start off.
-- The packs and prices below are a proposal. Nothing is sold until the owner opens 'world.credit_sales'.

create table if not exists private.world_items (
  key text primary key check (key ~ '^[a-z0-9_]{2,24}$'),
  kind text not null check (kind in ('suit', 'head', 'back', 'glow', 'car', 'finish')),
  price int not null check (price between 1 and 1000000),
  active boolean not null default true
);
create table if not exists private.world_packs (
  key text primary key, name text not null,
  credits int not null check (credits > 0), cents int not null check (cents >= 50), currency text not null default 'usd' check (currency ~ '^[a-z]{3}$'),
  active boolean not null default true
);
create table if not exists private.world_wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  bought int not null default 0 check (bought >= 0),
  wear jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists private.world_things (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item text not null references private.world_items(key),
  earned int not null, bought int not null, at timestamptz not null default now(),
  primary key (user_id, item)
);
-- Kept for the books when an account is deleted, without the name.
create table if not exists private.world_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  pack text not null, credits int not null, cents int not null, currency text not null, livemode boolean not null,
  status text not null default 'open' check (status in ('open', 'paid', 'refunded')),
  payment_intent text unique, refunded_cents int not null default 0, taken_back int not null default 0,
  created_at timestamptz not null default now(), paid_at timestamptz
);
create index if not exists world_orders_user on private.world_orders (user_id, paid_at);
create table if not exists private.world_member_packs (tier text primary key, credits int not null check (credits > 0));
create table if not exists private.world_member_months (
  user_id uuid not null references public.profiles(id) on delete cascade, month date not null, credits int not null, primary key (user_id, month)
);
do $$
declare t text;
begin
  foreach t in array array['world_items', 'world_packs', 'world_wallets', 'world_things', 'world_orders', 'world_member_packs', 'world_member_months'] loop
    execute format('alter table private.%I enable row level security', t);
    execute format('revoke all on private.%I from public, anon, authenticated', t);
  end loop;
end $$;

insert into public.app_settings (key, value, is_public, description) values
  ('world.shop', '"off"', true, 'Every World shop: "off" (hidden), "test" (admins only) or "open" (everyone)'),
  ('world.credit_sales', '"off"', true, 'Selling Every World credits for money: "off", "test" (admins only, Stripe test key) or "open" (everyone, needs a live Stripe key)'),
  ('world.month_cap_cents', '20000', false, 'The most one person can spend on Every World credits in 30 days, in cents')
on conflict (key) do nothing;

-- The same list, with names and pictures, is in src/features/worlds/shop.ts. tests/unit/worlds-shop.test.ts compares them.
insert into private.world_items (key, kind, price) values
  ('suit_dust', 'suit', 4000), ('suit_night', 'suit', 6000), ('suit_racer', 'suit', 8000), ('suit_white', 'suit', 9000), ('suit_grid', 'suit', 14000), ('suit_chrome', 'suit', 20000), ('suit_deep', 'suit', 26000), ('suit_gold', 'suit', 45000),
  ('head_antenna', 'head', 1500), ('head_cap', 'head', 2000), ('head_shades', 'head', 2500), ('head_cowboy', 'head', 4500), ('head_phones', 'head', 5000), ('head_visor', 'head', 7000), ('head_halo', 'head', 18000), ('head_crown', 'head', 40000),
  ('back_pack', 'back', 3000), ('back_cape', 'back', 9000), ('back_jet', 'back', 12000), ('back_wings', 'back', 32000),
  ('glow_magenta', 'glow', 3000), ('glow_ice', 'glow', 3000), ('glow_ember', 'glow', 3000), ('glow_violet', 'glow', 3000), ('glow_spectrum', 'glow', 15000),
  ('car_mini', 'car', 9000), ('car_pickup', 'car', 12000), ('car_coupe', 'car', 16000), ('car_one', 'car', 24000), ('car_hyper', 'car', 36000),
  ('finish_matte', 'finish', 8000), ('finish_chrome', 'finish', 18000), ('finish_aurora', 'finish', 28000), ('finish_gold', 'finish', 40000)
on conflict (key) do nothing;
insert into private.world_packs (key, name, credits, cents) values
  ('pocket', 'Pocket', 10000, 199), ('bag', 'Bag', 28000, 499), ('case', 'Case', 60000, 999), ('vault', 'Vault', 130000, 1999)
on conflict (key) do nothing;
insert into private.world_member_packs (tier, credits) values ('plus', 5000), ('premium', 15000), ('authority', 40000) on conflict (tier) do nothing;

-- ───────────────────────────── rules ─────────────────────────────
create or replace function private.world_switch(_key text, _uid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select case coalesce((select value #>> '{}' from public.app_settings where key = _key), 'off') when 'open' then true when 'test' then _uid is not null and private.has_role(_uid, array['super_admin', 'admin']) else false end
$$;
/** Takes a price out of somebody's credits, earned ones first. Locks both balances in the same order everywhere. */
create or replace function private.world_pay(_uid uuid, _price int) returns table (earned int, bought int) language plpgsql security definer set search_path = '' as $$
declare e int; b int;
begin
  select l.credits into e from private.world_lives l where l.user_id = _uid for update;
  insert into private.world_wallets (user_id) values (_uid) on conflict (user_id) do nothing;
  select w.bought into b from private.world_wallets w where w.user_id = _uid for update;
  e := coalesce(e, 0);
  if e + b < _price then raise exception 'You need % more credits.', to_char(_price - e - b, 'FM999,999,999') using errcode = 'P0001'; end if;
  earned := least(e, _price); bought := _price - earned;
  update private.world_lives l set credits = l.credits - world_pay.earned where l.user_id = _uid;
  update private.world_wallets w set bought = w.bought - world_pay.bought, updated_at = now() where w.user_id = _uid;
  return next;
end $$;
create or replace function private.world_wear_of(_uid uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select w.wear from private.world_wallets w where w.user_id = _uid), '{}'::jsonb)
$$;

-- ───────────────────────────── the shop ─────────────────────────────
/** What is for sale, what you have, and what you wear. */
create or replace function public.world_shop() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t text;
begin
  if v is not null and not private.is_active_user(v) then v := null; end if;
  if v is not null then t := private.member_tier(v); end if;
  return jsonb_build_object(
    'open', private.world_switch('world.shop', v), 'sales', private.world_switch('world.credit_sales', v),
    'items', (select jsonb_object_agg(i.key, i.price) from private.world_items i where i.active),
    'packs', (select jsonb_agg(jsonb_build_object('key', p.key, 'name', p.name, 'credits', p.credits, 'cents', p.cents, 'currency', p.currency) order by p.cents) from private.world_packs p where p.active),
    'mine', coalesce((select jsonb_agg(m.item order by m.at) from private.world_things m where m.user_id = v), '[]'::jsonb),
    'wear', private.world_wear_of(v),
    'bought', coalesce((select w.bought from private.world_wallets w where w.user_id = v), 0),
    'month', case when t is not null then (select jsonb_build_object('credits', p.credits, 'ready',
        not exists (select 1 from private.world_member_months m where m.user_id = v and m.month = date_trunc('month', now() at time zone 'utc')::date)) from private.world_member_packs p where p.tier = t) end);
end $$;
create or replace function public.world_get(_item text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); i private.world_items; p record;
begin
  if not private.world_switch('world.shop', v) then raise exception 'The shop is closed.' using errcode = 'P0001'; end if;
  select * into i from private.world_items where key = _item and active;
  if i.key is null then raise exception 'This is not for sale.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('world_get:' || v, 0));
  if exists (select 1 from private.world_things where user_id = v and item = _item) then raise exception 'You already have this.' using errcode = 'P0001'; end if;
  select * into p from private.world_pay(v, i.price);
  insert into private.world_things (user_id, item, earned, bought) values (v, _item, p.earned, p.bought);
  return jsonb_build_object('paid', p.earned, 'bought', (select w.bought from private.world_wallets w where w.user_id = v));
end $$;
/** Puts on what you own. Anything that is not yours, or not a colour, is refused. */
create or replace function public.world_wear(_wear jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); k text; x text; w jsonb := '{}'::jsonb;
begin
  if _wear is null or jsonb_typeof(_wear) <> 'object' then raise exception 'bad wear' using errcode = '22023'; end if;
  for k, x in select key, value from jsonb_each_text(_wear) loop
    continue when x is null;
    if k = 'paint' then
      if x !~ '^#[0-9a-f]{6}$' then raise exception 'bad colour' using errcode = '22023'; end if;
    elsif not exists (select 1 from private.world_things t join private.world_items i on i.key = t.item where t.user_id = v and t.item = x and i.kind = k) then
      raise exception 'This is not yours.' using errcode = 'P0001';
    end if;
    w := w || jsonb_build_object(k, x);
  end loop;
  insert into private.world_wallets (user_id, wear) values (v, w) on conflict (user_id) do update set wear = excluded.wear, updated_at = now();
  return w;
end $$;
/** The credits a membership brings, once a month. */
create or replace function public.world_month() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); n int; b int;
begin
  if not private.world_switch('world.shop', v) then raise exception 'The shop is closed.' using errcode = 'P0001'; end if;
  select p.credits into n from private.world_member_packs p where p.tier = private.member_tier(v);
  if n is null then raise exception 'This is for members.' using errcode = 'P0001'; end if;
  insert into private.world_member_months (user_id, month, credits) values (v, date_trunc('month', now() at time zone 'utc')::date, n) on conflict do nothing;
  if not found then raise exception 'You have this month''s credits already.' using errcode = 'P0001'; end if;
  insert into private.world_wallets as w (user_id, bought) values (v, n) on conflict (user_id) do update set bought = w.bought + excluded.bought, updated_at = now() returning w.bought into b;
  return jsonb_build_object('credits', n, 'bought', b);
end $$;

/** A home can be paid with both kinds of credits. `paid` is what came out of the earned ones. */
create or replace function public.world_buy(_lot int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); l private.world_lots; f int; p record;
begin
  perform 1 from private.world_lives where user_id = v for update;
  select * into l from private.world_lots where id = _lot for update;
  if l.id is null then raise exception 'no such building' using errcode = 'P0002'; end if;
  if exists (select 1 from private.world_homes where lot = _lot and user_id = v) then raise exception 'You already live here.' using errcode = 'P0001'; end if;
  if (select count(*) from private.world_homes where user_id = v) >= 5 then raise exception 'You have five homes. Give one back first.' using errcode = 'P0001'; end if;
  select * into p from private.world_pay(v, l.price);
  select max(n) into f from generate_series(1, l.floors) n where not exists (select 1 from private.world_homes h where h.lot = _lot and h.floor = n);
  if f is null then raise exception 'Every floor is taken.' using errcode = 'P0001'; end if;
  insert into private.world_homes (lot, floor, user_id) values (_lot, f, v);
  return jsonb_build_object('floor', f, 'paid', p.earned, 'bought', (select w.bought from private.world_wallets w where w.user_id = v), 'homes', private.world_homes_of(v));
end $$;

-- ───────────────────────────── money: only the Edge Function `membership` calls these ─────────────────────────────
/** Starts an order. The price comes from the table, never from the browser. */
create or replace function public.world_order(_uid uuid, _pack text, _livemode boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare s text := coalesce((select value #>> '{}' from public.app_settings where key = 'world.credit_sales'), 'off'); p private.world_packs; o uuid;
begin
  if not private.is_active_user(_uid) then return jsonb_build_object('error', 'account'); end if;
  if not private.world_switch('world.credit_sales', _uid) then return jsonb_build_object('error', 'not_on_sale'); end if;
  -- Test cards never buy for everybody, and real cards are never charged in a test.
  if (s = 'open') is distinct from _livemode then return jsonb_build_object('error', 'unavailable'); end if;
  -- Adults only: the birth year given at sign-up, and a promise on the page.
  if (select extract(year from now()) - case when u.raw_user_meta_data->>'birth_year' ~ '^\d{4}$' then (u.raw_user_meta_data->>'birth_year')::int end from auth.users u where u.id = _uid) < 18 then return jsonb_build_object('error', 'age'); end if;
  select * into p from private.world_packs where key = _pack and active;
  if p.key is null then return jsonb_build_object('error', 'pack'); end if;
  if p.cents + coalesce((select sum(q.cents - q.refunded_cents) from private.world_orders q where q.user_id = _uid and q.status = 'paid' and q.paid_at > now() - interval '30 days'), 0)
     > coalesce((select (value #>> '{}')::int from public.app_settings where key = 'world.month_cap_cents'), 20000) then return jsonb_build_object('error', 'cap'); end if;
  insert into private.world_orders (user_id, pack, credits, cents, currency, livemode) values (_uid, p.key, p.credits, p.cents, p.currency, _livemode) returning id into o;
  return jsonb_build_object('id', o, 'name', p.name, 'credits', p.credits, 'cents', p.cents, 'currency', p.currency);
end $$;
/** Stripe says an order is paid. Saying it twice changes nothing. */
create or replace function public.world_paid(_order uuid, _intent text, _cents int, _currency text, _livemode boolean) returns text language plpgsql security definer set search_path = '' as $$
declare o private.world_orders;
begin
  select * into o from private.world_orders where id = _order for update;
  if o.id is null then return 'unknown'; end if;
  if o.status <> 'open' then return 'again'; end if;
  if o.cents <> _cents or o.currency <> lower(_currency) or o.livemode <> _livemode or _intent is null then return 'mismatch'; end if;
  update private.world_orders set status = 'paid', payment_intent = _intent, paid_at = now() where id = o.id;
  if o.user_id is null then return 'orphan'; end if;
  insert into private.world_wallets as w (user_id, bought) values (o.user_id, o.credits) on conflict (user_id) do update set bought = w.bought + excluded.bought, updated_at = now();
  return 'ok';
end $$;
/** Money went back, in all or in part: as much of the credits goes back too, as far as they are still there. */
create or replace function public.world_refunded(_intent text, _cents int) returns text language plpgsql security definer set search_path = '' as $$
declare o private.world_orders; due int; n int;
begin
  select * into o from private.world_orders where payment_intent = _intent for update;
  if o.id is null then return 'unknown'; end if;
  if _cents <= o.refunded_cents then return 'again'; end if;
  due := floor(o.credits::numeric * least(_cents, o.cents) / o.cents)::int - floor(o.credits::numeric * o.refunded_cents / o.cents)::int;
  if o.user_id is not null then
    select least(w.bought, due) into n from private.world_wallets w where w.user_id = o.user_id for update;
    update private.world_wallets w set bought = w.bought - coalesce(n, 0), updated_at = now() where w.user_id = o.user_id;
  end if;
  update private.world_orders set refunded_cents = least(_cents, o.cents), taken_back = o.taken_back + coalesce(n, 0), status = case when _cents >= o.cents then 'refunded' else 'paid' end where id = o.id;
  return 'ok';
end $$;

revoke all on function private.world_switch(text, uuid), private.world_pay(uuid, int), private.world_wear_of(uuid) from public, anon, authenticated;
revoke all on function public.world_shop(), public.world_get(text), public.world_wear(jsonb), public.world_month(), public.world_buy(int), public.world_order(uuid, text, boolean), public.world_paid(uuid, text, int, text, boolean), public.world_refunded(text, int) from public, anon, authenticated;
grant execute on function public.world_shop() to anon, authenticated;
grant execute on function public.world_get(text), public.world_wear(jsonb), public.world_month(), public.world_buy(int) to authenticated;
grant execute on function public.world_order(uuid, text, boolean), public.world_paid(uuid, text, int, text, boolean), public.world_refunded(text, int) to service_role;

-- The others see what you wear, and your things are part of the data you can download.
create or replace function pg_temp.patch(_fn regproc, _from text, _to text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn);
begin
  if position(_to in d) > 0 then return; end if;
  if (length(d) - length(replace(d, _from, ''))) / length(_from) <> 1 then raise exception 'patch %: expected text not found exactly once: %', _fn, _from; end if;
  execute replace(d, _from, _to);
end $$;
select pg_temp.patch('public.world_enter', $a$'being', h.being, 'handle'$a$, $b$'being', h.being, 'wear', private.world_wear_of(h.user_id), 'handle'$b$);
select pg_temp.patch('public.export_my_data', $a$|| jsonb_build_object('homes', private.world_homes_of(v)),$a$, $b$|| jsonb_build_object('homes', private.world_homes_of(v)),
    'every_world_shop', jsonb_build_object('bought_credits', (select w.bought from private.world_wallets w where w.user_id = v), 'wear', private.world_wear_of(v),
      'things', (select jsonb_agg(to_jsonb(t) - 'user_id' order by t.at) from private.world_things t where t.user_id = v),
      'orders', (select jsonb_agg(to_jsonb(o) - 'user_id' order by o.created_at) from private.world_orders o where o.user_id = v and o.status <> 'open')),$b$);
