-- Alienbook creative suite — Avatar Studio persistence (local first; never applied to production by agents)
-- * The existing public.avatars table stores one Avatar Studio design per being so it follows them
--   across devices (RLS already: public read, own-row write).
-- * save_my_avatar(): a single validated upsert for the caller's own design. SECURITY INVOKER, so the
--   table's RLS still decides what may be written; the server stamps generated_at and user_id.
-- * Column-level grants: clients can only write design fields, never user_id on update or timestamps.
-- * NOT VALID checks bound client-supplied sizes/shapes for new writes without touching legacy rows.
-- * A unique index on user_id is added only when no duplicates exist (no data is deleted here).
-- Rollback: supabase/rollback/20261129000730_creative.down.sql

-- ── shape checks (new rows / updates only) ──────────────────────────────────────────────────────
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'avatars_species_shape' and conrelid = 'public.avatars'::regclass) then
    alter table public.avatars add constraint avatars_species_shape
      check (species is null or species ~ '^[a-z_]{2,32}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'avatars_aura_shape' and conrelid = 'public.avatars'::regclass) then
    alter table public.avatars add constraint avatars_aura_shape
      check (aura_color is null or aura_color ~ '^#[0-9A-Fa-f]{6}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'avatars_layers_shape' and conrelid = 'public.avatars'::regclass) then
    alter table public.avatars add constraint avatars_layers_shape
      check (layers is null or (jsonb_typeof(layers) = 'object' and pg_column_size(layers) <= 4096)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'avatars_accessories_shape' and conrelid = 'public.avatars'::regclass) then
    alter table public.avatars add constraint avatars_accessories_shape
      check (accessories is null or cardinality(accessories) <= 8) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'avatars_card_url_shape' and conrelid = 'public.avatars'::regclass) then
    alter table public.avatars add constraint avatars_card_url_shape
      check (aura_card_url is null or (aura_card_url ~ '^https?://' and char_length(aura_card_url) <= 600)) not valid;
  end if;
end $$;

-- ── one design per being (only when the data already allows it) ─────────────────────────────────
do $$ begin
  if not exists (select 1 from public.avatars group by user_id having count(*) > 1) then
    create unique index if not exists avatars_user_id_key on public.avatars (user_id);
  else
    raise notice 'avatars has duplicate user_id rows; unique index skipped (save_my_avatar updates the newest row)';
  end if;
end $$;

-- ── server-stamped timestamp ─────────────────────────────────────────────────────────────────────
create or replace function private.avatars_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;            -- ownership never moves
  end if;
  if current_user in ('authenticated', 'anon') then
    new.generated_at := now();             -- clients never choose timestamps
  end if;
  return new;
end $$;
drop trigger if exists avatars_before_write on public.avatars;
create trigger avatars_before_write before insert or update on public.avatars
  for each row execute function private.avatars_before_write();

-- ── column-level write grants ────────────────────────────────────────────────────────────────────
revoke insert, update on public.avatars from authenticated;
grant insert (user_id, species, aura_color, layers, accessories, aura_card_url) on public.avatars to authenticated;
grant update (species, aura_color, layers, accessories, aura_card_url) on public.avatars to authenticated;
revoke insert, update, delete on public.avatars from anon;

-- ── validated upsert of the caller's own design ──────────────────────────────────────────────────
create or replace function public.save_my_avatar(
  _species text, _aura_color text, _layers jsonb, _accessories text[], _card_url text default null
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v uuid := (select auth.uid());
  rid uuid;
  acc text[] := coalesce(_accessories, '{}');
  a text;
begin
  if v is null then raise exception 'sign in to save your avatar' using errcode = '42501'; end if;
  if not private.is_active_user(v) then raise exception 'account is not active' using errcode = '42501'; end if;
  if _species is null or _species !~ '^[a-z_]{2,32}$' then raise exception 'invalid species' using errcode = '22023'; end if;
  if _aura_color is null or _aura_color !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'invalid aura color' using errcode = '22023'; end if;
  if _layers is null or jsonb_typeof(_layers) <> 'object' or pg_column_size(_layers) > 4096 then
    raise exception 'invalid avatar layers' using errcode = '22023';
  end if;
  if cardinality(acc) > 8 then raise exception 'too many accessories' using errcode = '22023'; end if;
  foreach a in array acc loop
    if a !~ '^[a-z0-9-]{1,32}$' then raise exception 'invalid accessory' using errcode = '22023'; end if;
  end loop;
  if _card_url is not null and (_card_url !~ '^https?://' or char_length(_card_url) > 600) then
    raise exception 'invalid card url' using errcode = '22023';
  end if;

  select id into rid from public.avatars where user_id = v order by generated_at desc nulls last, id desc limit 1 for update;
  if rid is null then
    insert into public.avatars (user_id, species, aura_color, layers, accessories, aura_card_url)
    values (v, _species, upper(_aura_color), _layers, acc, _card_url)
    returning id into rid;
  else
    update public.avatars
       set species = _species, aura_color = upper(_aura_color), layers = _layers, accessories = acc,
           aura_card_url = coalesce(_card_url, aura_card_url)
     where id = rid;
  end if;
  return (select jsonb_build_object('id', x.id, 'species', x.species, 'aura_color', x.aura_color, 'layers', x.layers,
                                    'accessories', x.accessories, 'aura_card_url', x.aura_card_url, 'generated_at', x.generated_at)
            from public.avatars x where x.id = rid);
end $$;
revoke execute on function public.save_my_avatar(text, text, jsonb, text[], text) from public, anon;
grant execute on function public.save_my_avatar(text, text, jsonb, text[], text) to authenticated;
