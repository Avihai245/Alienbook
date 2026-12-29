-- Portrait scenes: a job is either a lineage portrait or a scene. Applied to production on 2026-12-06 as
-- `portrait_scenes`; the file was missing from the repository, so a rebuild from it failed at portrait_kits.
alter table public.portrait_jobs add column if not exists kind text not null default 'portrait' check (kind in ('portrait','scene'));
alter table public.portrait_jobs add column if not exists scene text check (scene is null or scene ~ '^[a-z]{2,20}$');
create index if not exists portrait_jobs_user_created on public.portrait_jobs (user_id, created_at desc);
