-- The Guide desk takes turns: news, everyday life, old documents and the Record.
begin;
create temp table t_results (name text, ok boolean);
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', h || '@notes.test', '', now(), '{"provider":"email"}', json_build_object('handle', h)::jsonb, now(), now()
  from (select distinct handle h from private.guide_notes) x;
update public.profiles set is_demo = true, species = 'orion' where handle in (select handle from private.guide_notes);

create temp table t_day as select private.guide_desk_post(1) id;
insert into t_results select 'everyday turn: a plain post in the words of the note, by its Guide',
  exists (select 1 from t_day d join public.transmissions t on t.id = d.id join public.guide_shares s on s.transmission_id = t.id
           join private.guide_notes n on 'note:' || n.ref = s.ref join public.profiles p on p.id = t.author_id
          where n.kind = 'everyday' and t.content = n.body and t.link_url is null and p.handle = n.handle and p.is_demo);

do $$ begin for i in 1..80 loop perform private.guide_desk_post(1); end loop; end $$;
insert into t_results select 'everyday turn: each note is posted once',
  (select count(*) = (select count(*) from private.guide_notes where kind = 'everyday') and count(distinct ref) = count(*) from public.guide_shares where ref like 'note:everyday-%');

do $$ begin for i in 1..200 loop perform private.guide_desk_post(2); end loop; end $$;
insert into t_results select 'document turn: every document is posted with a title and an Alienbook link',
  (select count(*) = (select count(*) from private.guide_notes where kind = 'document') from public.guide_shares s join private.guide_notes n on 'note:' || n.ref = s.ref
     join public.transmissions t on t.id = s.transmission_id join public.link_previews l on l.url = t.link_url
    where n.kind = 'document' and l.title = n.title and t.link_url = 'https://alienbook.io' || n.path);
insert into t_results select 'members can neither read the notes nor run the desk',
  not has_table_privilege('authenticated', 'private.guide_notes', 'select') and not has_function_privilege('anon', 'private.guide_desk_post(integer)', 'execute') and not has_function_privilege('authenticated', 'private.guide_desk_post(integer)', 'execute');
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where ok is not true)) from t_results;
do $$ begin if exists (select 1 from t_results where ok is not true) then raise exception 'guide notes tests failed'; end if; end $$;
rollback;
