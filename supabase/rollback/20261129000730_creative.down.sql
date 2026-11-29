-- Rollback for 20261129000730_creative.sql
drop function if exists public.save_my_avatar(text, text, jsonb, text[], text);
drop trigger if exists avatars_before_write on public.avatars;
drop function if exists private.avatars_before_write();
drop index if exists public.avatars_user_id_key;
alter table public.avatars drop constraint if exists avatars_species_shape;
alter table public.avatars drop constraint if exists avatars_aura_shape;
alter table public.avatars drop constraint if exists avatars_layers_shape;
alter table public.avatars drop constraint if exists avatars_accessories_shape;
alter table public.avatars drop constraint if exists avatars_card_url_shape;
-- restore the previous table-wide write grants
grant insert, update on public.avatars to authenticated;
