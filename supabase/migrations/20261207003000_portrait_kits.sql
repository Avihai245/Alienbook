-- Photo kits: portrait_jobs.scene may also hold "<kit>.<shot>" (shot 0-2).
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid='public.portrait_jobs'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%scene%' loop
    execute format('alter table public.portrait_jobs drop constraint %I', c);
  end loop;
end $$;
alter table public.portrait_jobs add constraint portrait_jobs_scene_check check (scene is null or scene ~ '^[a-z]{2,20}(\.[0-2])?$');
