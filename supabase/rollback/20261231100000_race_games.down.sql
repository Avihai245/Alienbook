-- Undo of 20261231100000_race_games.sql: no new scores are taken. Scores already saved stay.
update public.game_catalog set active = false where key in ('street_race', 'star_race');
