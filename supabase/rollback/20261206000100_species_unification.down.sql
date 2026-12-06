-- Rollback of 20261206000100_species_unification.sql.
-- Postgres cannot drop enum values. Rolling back means moving beings on the new lineages to the closest original
-- one, so the app's older 9-value list can display them. The enum values stay (unused). Run only if needed.
update public.profiles set species = case species::text
  when 'grey' then 'arcturian' when 'yahyel' then 'arcturian' when 'interdimensional' then 'arcturian'
  when 'nordic' then 'pleiadian' when 'anunnaki' then 'pleiadian' when 'venusian' then 'pleiadian'
  when 'tall_white' then 'andromedan' when 'time_traveler' then 'andromedan' when 'starseed' then 'andromedan'
  when 'essassani' then 'human' when 'hybrid' then 'human' when 'agarthan' then 'human'
  when 'blue_avian' then 'orion' when 'felinoid' then 'lyran' when 'hathor' then 'lyran'
  when 'draconian' then 'reptilian' when 'insectoid' then 'mantis'
  when 'aquatic' then 'sirian' when 'lemurian' then 'sirian' when 'atlantean' then 'sirian'
  else species::text end::public.species_type
 where species::text not in ('pleiadian','arcturian','sirian','lyran','andromedan','reptilian','orion','mantis','human');
