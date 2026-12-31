-- Undoes 20261231300000_world_shop.sql. Everything bought in the shop is deleted. If credits were ever sold for money,
-- set 'world.credit_sales' to "off", refund what people have not used in Stripe, and keep a copy of private.world_orders first.
do $$
declare d text := pg_get_functiondef('public.world_enter'::regproc);
begin execute replace(d, $a$'wear', private.world_wear_of(h.user_id), $a$, ''); end $$;
do $$
declare d text := pg_get_functiondef('public.export_my_data'::regproc);
begin execute regexp_replace(d, '    ''every_world_shop'', [^\n]*\n[^\n]*\n[^\n]*\n', ''); end $$;
-- A home is paid with earned credits only, as in 20261231200000.
create or replace function public.world_buy(_lot int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.world_uid(); l private.world_lots; have int; f int;
begin
  select credits into have from private.world_lives where user_id = v for update;
  select * into l from private.world_lots where id = _lot for update;
  if l.id is null then raise exception 'no such building' using errcode = 'P0002'; end if;
  if exists (select 1 from private.world_homes where lot = _lot and user_id = v) then raise exception 'You already live here.' using errcode = 'P0001'; end if;
  if (select count(*) from private.world_homes where user_id = v) >= 5 then raise exception 'You have five homes. Give one back first.' using errcode = 'P0001'; end if;
  if coalesce(have, 0) < l.price then raise exception 'You need % more credits.', to_char(l.price - coalesce(have, 0), 'FM999,999,999') using errcode = 'P0001'; end if;
  select max(n) into f from generate_series(1, l.floors) n where not exists (select 1 from private.world_homes h where h.lot = _lot and h.floor = n);
  if f is null then raise exception 'Every floor is taken.' using errcode = 'P0001'; end if;
  update private.world_lives set credits = credits - l.price where user_id = v;
  insert into private.world_homes (lot, floor, user_id) values (_lot, f, v);
  return jsonb_build_object('floor', f, 'paid', l.price, 'homes', private.world_homes_of(v));
end $$;
drop function if exists public.world_shop(), public.world_get(text), public.world_wear(jsonb), public.world_month(), public.world_order(uuid, text, boolean), public.world_paid(uuid, text, int, text, boolean), public.world_refunded(text, int),
  private.world_pay(uuid, int), private.world_wear_of(uuid), private.world_switch(text, uuid);
drop table if exists private.world_member_months, private.world_member_packs, private.world_orders, private.world_things, private.world_wallets, private.world_packs, private.world_items;
delete from public.app_settings where key in ('world.shop', 'world.credit_sales', 'world.month_cap_cents');
