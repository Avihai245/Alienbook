-- Rollback of 20261206165453_lesson_audio.sql. Audio files stay in the bucket until removed in the dashboard.
drop table if exists public.lesson_audio;
delete from public.app_settings where key = 'limits.ali_per_day';
