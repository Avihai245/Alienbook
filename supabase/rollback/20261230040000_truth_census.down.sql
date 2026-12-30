-- Rollback for 20261230040000_truth_census.sql. This deletes every census answer.
do $$ begin
  if to_regprocedure('private.export_my_data_core()') is not null then
    drop function if exists public.export_my_data();
    alter function private.export_my_data_core() set schema public;
    alter function public.export_my_data_core() rename to export_my_data;
    revoke all on function public.export_my_data() from public, anon;
    grant execute on function public.export_my_data() to authenticated;
  end if;
end $$;
drop function if exists public.census_answer(jsonb), public.census_forget(), public.census_results();
drop table if exists public.census_answers, public.census_questions;
