-- Species unification: the app offers 29 lineages but species_type accepted only 9, so 20 lineages could be
-- designed in the Avatar Studio yet never saved on a profile. This adds the missing values. Additive only:
-- existing rows, functions (they compare species::text or use enum_range) and the daily automation are unchanged.
-- ALTER TYPE ... ADD VALUE cannot run inside a transaction block that later uses the value; nothing here uses it.
-- Rollback: supabase/rollback/20261206000100_species_unification.down.sql
alter type public.species_type add value if not exists 'grey';
alter type public.species_type add value if not exists 'nordic';
alter type public.species_type add value if not exists 'tall_white';
alter type public.species_type add value if not exists 'yahyel';
alter type public.species_type add value if not exists 'essassani';
alter type public.species_type add value if not exists 'hybrid';
alter type public.species_type add value if not exists 'blue_avian';
alter type public.species_type add value if not exists 'felinoid';
alter type public.species_type add value if not exists 'draconian';
alter type public.species_type add value if not exists 'insectoid';
alter type public.species_type add value if not exists 'aquatic';
alter type public.species_type add value if not exists 'time_traveler';
alter type public.species_type add value if not exists 'interdimensional';
alter type public.species_type add value if not exists 'anunnaki';
alter type public.species_type add value if not exists 'hathor';
alter type public.species_type add value if not exists 'venusian';
alter type public.species_type add value if not exists 'agarthan';
alter type public.species_type add value if not exists 'lemurian';
alter type public.species_type add value if not exists 'atlantean';
alter type public.species_type add value if not exists 'starseed';
