-- The Truth Census (/census): ten short questions about aliens, secrecy, trust and identity, shown beside published polls.
-- Answers are private. A member can read, change and delete only their own; nobody else, staff screens included, gets
-- a list of who answered what. Everyone sees percentages, and only once a question has 20 answers, so a small group
-- can never be read back to a person. Demo Guides and test accounts are never counted.

create table if not exists public.census_questions (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  choices text[] not null check (cardinality(choices) between 2 and 6),
  active boolean not null default true
);
create table if not exists public.census_answers (
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id text not null references public.census_questions(id) on delete cascade,
  choice text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists census_answers_question_idx on public.census_answers (question_id, choice);

alter table public.census_questions enable row level security;
alter table public.census_answers enable row level security;
revoke all on public.census_questions, public.census_answers from public, anon, authenticated;
grant select on public.census_answers to authenticated;
drop policy if exists "census_answers: read own" on public.census_answers;
create policy "census_answers: read own" on public.census_answers for select to authenticated using (user_id = (select auth.uid()));

-- The wording lives in src/features/census/questions.ts; a unit test keeps the two lists the same.
insert into public.census_questions (id, choices) values
  ('secrecy',  array['yes', 'no', 'unsure']),
  ('exist',    array['yes', 'no', 'unsure']),
  ('visited',  array['yes', 'no', 'unsure']),
  ('ufos',     array['explained', 'craft', 'unsure']),
  ('here_now', array['likely', 'unlikely', 'unsure']),
  ('seen',     array['yes', 'no']),
  ('contact',  array['yes', 'no', 'unsure']),
  ('feel',     array['happy', 'neither', 'unhappy', 'unsure']),
  ('trust',    array['governments', 'scientists', 'witnesses', 'journalists', 'own_research', 'nobody']),
  ('identity', array['human', 'starseed', 'hybrid', 'something_else', 'exploring'])
on conflict (id) do update set choices = excluded.choices, active = true;

-- Percentages for every active question, and the caller's own answers.
create or replace function public.census_results() returns jsonb
language sql stable security definer set search_path = '' as $$
  with counted as (
    select a.question_id, a.choice, count(*) as n
      from public.census_answers a join public.profiles p on p.id = a.user_id
     where not coalesce(p.is_demo, false) and not coalesce(p.is_test, false) and p.account_status = 'active'
     group by 1, 2
  ), totals as (select question_id, sum(n)::int as total from counted group by 1)
  select jsonb_build_object(
    'minimum', 20,
    'questions', coalesce((select jsonb_object_agg(q.id, jsonb_build_object(
        'total', case when t.total >= 20 then t.total end,
        'open', coalesce(t.total, 0) >= 20,
        'percent', case when t.total >= 20 then (
            select jsonb_object_agg(c.choice, round(100.0 * coalesce(k.n, 0) / t.total)::int)
              from unnest(q.choices) c(choice) left join counted k on k.question_id = q.id and k.choice = c.choice) end))
      from public.census_questions q left join totals t on t.question_id = q.id where q.active), '{}'::jsonb),
    'mine', coalesce((select jsonb_object_agg(a.question_id, a.choice) from public.census_answers a where a.user_id = (select auth.uid())), '{}'::jsonb));
$$;

-- Saves one or more answers ({"question": "choice"}) and returns the fresh results.
create or replace function public.census_answer(_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in to add your answers' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'your account can''t answer right now' using errcode = '42501'; end if;
  if _answers is null or jsonb_typeof(_answers) <> 'object' or _answers = '{}'::jsonb then
    raise exception 'choose an answer first' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_each(_answers) e
      left join public.census_questions q on q.id = e.key and q.active
     where q.id is null or jsonb_typeof(e.value) <> 'string' or not ((e.value #>> '{}') = any (q.choices))
  ) then raise exception 'that answer isn''t on the list' using errcode = '22023'; end if;
  insert into public.census_answers as a (user_id, question_id, choice)
  select v, e.key, e.value from jsonb_each_text(_answers) e
  on conflict (user_id, question_id) do update set choice = excluded.choice, updated_at = now()
   where a.choice is distinct from excluded.choice;
  return public.census_results();
end $$;

-- Deletes every answer of the caller.
create or replace function public.census_forget() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'sign in first' using errcode = '28000'; end if;
  delete from public.census_answers where user_id = (select auth.uid());
end $$;

revoke all on function public.census_results(), public.census_answer(jsonb), public.census_forget() from public, anon, authenticated;
grant execute on function public.census_results() to anon, authenticated;
grant execute on function public.census_answer(jsonb), public.census_forget() to authenticated;

-- "Download your data" includes the answers. The existing export moves to the private schema unchanged and the public
-- one adds this section to it.
do $$ begin
  if to_regprocedure('private.export_my_data_core()') is null then
    alter function public.export_my_data() rename to export_my_data_core;
    alter function public.export_my_data_core() set schema private;
  end if;
end $$;
revoke all on function private.export_my_data_core() from public, anon, authenticated;
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.export_my_data_core() || jsonb_build_object('census_answers', coalesce((
    select jsonb_agg(jsonb_build_object('question', a.question_id, 'answer', a.choice, 'at', a.updated_at) order by a.question_id)
      from public.census_answers a where a.user_id = (select auth.uid())), '[]'::jsonb));
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
