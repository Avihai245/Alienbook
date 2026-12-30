-- Hides Every World from scoring. The row stays, because game_scores may already reference it.
update public.game_catalog set active = false where key = 'every_world';
