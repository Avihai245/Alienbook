-- Hides the six perception games from scoring. Rows stay, because game_scores may already reference them.
update public.game_catalog set active = false
 where key in ('wide_gaze', 'hidden_current', 'star_keeper', 'flame_gaze', 'symbol_sense', 'inner_clock');
