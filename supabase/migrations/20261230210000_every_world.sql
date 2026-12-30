-- Every World, the open world game on /every-world. submit_game_score() only accepts games listed here.
-- The score is every credit ever earned in the game (credits are play money and cannot be bought).
insert into public.game_catalog (key, name, max_score, min_score, lower_is_better, active) values
  ('every_world', 'Every World', 1000000, 1, false, true)
on conflict (key) do update set name = excluded.name, max_score = excluded.max_score, min_score = excluded.min_score,
  lower_is_better = excluded.lower_is_better, active = excluded.active;
