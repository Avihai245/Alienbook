-- Six perception games for "Train your third eye" on /games. submit_game_score() only accepts games listed here.
insert into public.game_catalog (key, name, max_score, min_score, lower_is_better, active) values
  ('wide_gaze', 'Wide Gaze', 1000, 1, false, true), ('hidden_current', 'Hidden Current', 1000, 1, false, true),
  ('star_keeper', 'Star Keeper', 1000, 1, false, true), ('flame_gaze', 'Flame Gaze', 1000, 1, false, true),
  ('symbol_sense', 'Symbol Sense', 25, 1, false, true), ('inner_clock', 'Inner Clock', 500, 1, false, true)
on conflict (key) do update set name = excluded.name, max_score = excluded.max_score, min_score = excluded.min_score,
  lower_is_better = excluded.lower_is_better, active = excluded.active;
