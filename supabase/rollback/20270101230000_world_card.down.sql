-- Undoes 20270101230000_world_card.sql. Nothing is stored by it.
drop function if exists public.world_card(text), public.world_now(), public.world_talk(text);
drop index if exists public.transmissions_evidence;
