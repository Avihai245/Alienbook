-- Rollback of 20261206153503_species_portraits.sql. Generated images stay in storage (they may be profile pictures).
drop function if exists public.portrait_finish(uuid, text, text);
drop function if exists public.portrait_claim(uuid, text);
drop function if exists public.portrait_quota();
drop table if exists public.portrait_jobs;
delete from public.app_settings where key in ('features.portraits', 'limits.portraits_per_day');
