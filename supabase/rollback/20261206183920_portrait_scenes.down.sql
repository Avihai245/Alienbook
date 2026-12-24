-- Rollback of 20261206183920_portrait_scenes.sql. Deletes which scene each picture was made for; the pictures stay.
drop index if exists public.portrait_jobs_user_created;
alter table public.portrait_jobs drop column if exists scene, drop column if exists kind;
