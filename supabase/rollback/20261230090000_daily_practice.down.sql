-- Rollback of 20261230090000_daily_practice.sql. Recounted likes stay as they are: the old numbers were invented.
-- record_learning, bump_ai_usage and the patched get_feed, viewer_context, handle_new_user and the report trigger
-- keep working; restore them from 20261224160000, 20261130000100, 20261129000900 and 20261129000820 if needed.
drop trigger if exists transmissions_zero_engagement on public.transmissions;
drop function if exists private.engagement_starts_at_zero();
drop trigger if exists guide_shares_room on public.guide_shares;
drop function if exists private.guide_share_to_room();
drop function if exists private.room_for(text);
drop function if exists public.claim_invite(text);
drop function if exists public.my_practice();
drop function if exists public.log_practice(uuid, int);
drop function if exists public.start_practice(text, text);
drop table if exists public.practice_sessions;
delete from public.learning_events where kind = 'practice';
delete from public.app_settings where key = 'limits.ai_site_per_day';
drop index if exists public.ai_usage_day_kind;
drop index if exists public.post_views_visitor_recent;
