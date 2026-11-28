-- Rollback for 20261129000740_discovery_settings.sql (read-only RPCs; no data is touched).
drop function if exists public.get_tribe_feed(text, timestamptz, uuid, integer);
drop function if exists public.discover_beings(text, integer, integer);
