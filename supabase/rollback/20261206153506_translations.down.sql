-- Rollback of 20261206153506_translations.sql.
drop table if exists public.transmission_translations;
delete from public.app_settings where key in ('features.translate', 'limits.translations_per_day');
