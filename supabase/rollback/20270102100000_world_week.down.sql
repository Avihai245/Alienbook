-- Undoes 20270102100000_world_week.sql. The sums of every week and the floors of the tower are deleted.
drop function if exists public.world_push(text, jsonb), public.world_week();
drop function if exists private.world_monday();
drop table if exists private.world_did, private.world_turf;
