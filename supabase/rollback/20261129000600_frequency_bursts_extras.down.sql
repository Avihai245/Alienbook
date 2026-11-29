begin;
drop function if exists public.get_frequency(text);
drop function if exists public.get_bursts(integer);
drop function if exists public.record_post_views(uuid[]);
drop function if exists public.species_population();
drop function if exists private.frequency_karma(uuid);
drop function if exists private.level_index(integer);
commit;
