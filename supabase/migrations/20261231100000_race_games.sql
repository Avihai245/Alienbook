-- Street Race and Star Race, on /street-race and /star-race. submit_game_score() only accepts games listed here.
-- The score is how well a race went against the clock (1,000 for the track's good time, more for faster), plus 300, 180 or 90 for the podium.
insert into public.game_catalog (key, name, max_score, min_score, lower_is_better, active) values
  ('street_race', 'Street Race', 3000, 1, false, true),
  ('star_race', 'Star Race', 3000, 1, false, true)
on conflict (key) do update set name = excluded.name, max_score = excluded.max_score, min_score = excluded.min_score,
  lower_is_better = excluded.lower_is_better, active = excluded.active;
