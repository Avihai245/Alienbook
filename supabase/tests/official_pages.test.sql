-- The official pages: labelled automated accounts nobody can sign in to, and a desk that rotates and never repeats a story.
begin;
create temp table t_results (name text, ok boolean);
insert into t_results select 'seven labelled pages, with no password, member number or welcome credits',
  (select count(*) = 7 and bool_and(p.is_demo and p.handle = o.handle and p.member_no is null and u.encrypted_password = '')
     from private.official_pages o join public.profiles p on p.id = o.id join auth.users u on u.id = o.id)
  and not exists (select 1 from public.credit_ledger l join private.official_pages o on o.id = l.user_id)
  and not exists (select 1 from auth.identities i join private.official_pages o on o.id = i.user_id);
insert into t_results select 'a new member still gets a number and credits',
  (select bool_and(tgenabled = 'O') from pg_trigger where tgname in ('profiles_member_no', 'profiles_credits_welcome', 'profiles_join_official_channel'));

delete from public.guide_shares;
update public.transmissions t set deleted_at = now() from private.official_pages o where t.author_id = o.id;
delete from public.wire_items;
create temp table t_story (id uuid default gen_random_uuid(), topic text, title text, n integer);
insert into t_story (topic, title, n) values
  ('disclosure', 'Congressman names a new adviser for unidentified objects', 1), ('disclosure', 'New adviser named by congressman for unidentified objects', 2),
  ('disclosure', 'Pilots describe bright lights above the Pacific', 3), ('space', 'A distant planet shows signs of water vapour', 4),
  ('frontier', 'Clay tablet found beneath a Baghdad courtyard', 5), ('tech', 'Walking machine climbs stairs without help', 6);
insert into public.wire_items (id, url, title, source, topic, published_at) select id, 'https://example.org/' || n, title, 'x', topic, now() - make_interval(hours => n) from t_story;
update public.briefs b set status = 'done', headline_ours = true, title = s.title, summary = 'Summary.', question = 'Why?', updated_at = now(),
       sources = '[{"title":"a","url":"https://a.example"},{"title":"b","url":"https://b.example"}]' from t_story s where b.ref = 'wire:' || s.id;
create temp table t_day (i integer, id uuid);
do $$ begin for i in 1..5 loop insert into t_day values (i, private.official_post('news')); end loop; end $$;
insert into t_results select 'each subject is posted by its own page',
  (select count(*) = 5 and bool_and(p.handle = case s.topic when 'space' then 'alienspace' when 'frontier' then 'alienresearch' when 'tech' then 'alientech' else 'aliennews' end)
     from t_day d join public.transmissions t on t.id = d.id join public.profiles p on p.id = t.author_id join public.guide_shares g on g.transmission_id = t.id join t_story s on 'wire:' || s.id = g.ref);
insert into t_results select 'the four news pages take turns before one posts again',
  (select count(distinct t.author_id) = 4 from t_day d join public.transmissions t on t.id = d.id where d.i <= 4);
insert into t_results select 'the same story in other words is not posted twice',
  (select count(*) = 1 from public.guide_shares g join t_story s on 'wire:' || s.id = g.ref where s.n in (1, 2));

create temp table t_ask as select private.official_post('question') id from generate_series(1, 60);
insert into t_results select 'questions come from the Alienbook page, once each, and votes have their options',
  (select count(distinct g.ref) = (select count(*) from private.official_notes where kind = 'question' and room is null) from public.guide_shares g join private.official_notes n on 'note:' || n.ref = g.ref where n.kind = 'question' and n.room is null)
  and not exists (select 1 from public.guide_shares g join private.official_notes n on 'note:' || n.ref = g.ref join public.transmissions t on t.id = g.transmission_id join public.profiles p on p.id = t.author_id
                   where n.kind = 'question' and (p.handle <> 'alienbook' or cardinality(n.options) is distinct from
                         (select nullif(count(*), 0)::integer from public.polls l join public.poll_options x on x.poll_id = l.id where l.transmission_id = t.id)));
create temp table t_doc as select private.official_post('document') id;
insert into t_results select 'documents come from Alien Research with their picture',
  (select p.handle = 'alienresearch' and l.image_url is not null from t_doc d join public.transmissions t on t.id = d.id join public.profiles p on p.id = t.author_id join public.link_previews l on l.url = t.link_url);
insert into t_results select 'a question for everyone stays in the open, a community question goes to its community',
  not exists (select 1 from t_ask a join public.transmissions t on t.id = a.id join public.guide_shares g on g.transmission_id = t.id
                join private.official_notes n on 'note:' || n.ref = g.ref where (n.room is null) <> (t.community_id is null));
insert into t_results select 'members can neither read the notes nor run the desk',
  not has_table_privilege('authenticated', 'private.official_notes', 'select') and not has_table_privilege('anon', 'private.official_pages', 'select')
  and not has_function_privilege('authenticated', 'private.official_post(text)', 'execute') and not has_function_privilege('anon', 'private.guide_desk_post()', 'execute');
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where ok is not true)) from t_results;
do $$ begin if exists (select 1 from t_results where ok is not true) then raise exception 'official pages tests failed'; end if; end $$;
rollback;
