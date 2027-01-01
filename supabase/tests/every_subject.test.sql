-- Communities for every subject (20270102100000): subjects, titled discussions, the topic pages, the opening questions.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/every_subject.test.sql
begin;
set client_min_messages = warning;

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;

create function pg_temp.as_user(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{}', true);
end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
create function pg_temp.must_fail(_name text, _sql text, _pattern text default '.') returns void language plpgsql as $$
declare msg text;
begin
  begin
    execute _sql;
    insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into t_results values (_name, msg ~* _pattern, msg);
  end;
end $$;

create function pg_temp.u(n integer) returns uuid language sql immutable as $$ select ('5d000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.p(n integer) returns uuid language sql immutable as $$ select ('5d100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.say(_id uuid, _room text, _title text, _body text) returns jsonb language sql as $$
  select public.publish_posts(jsonb_build_array(jsonb_build_object('id', _id, 'content', _body)),
    jsonb_build_object('community_id', (select id from public.communities where slug = _room), 'title', _title)) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 ann runs the rooms · 2 ben is a stranger
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated', 'es_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'es_' || h)::jsonb, now(), now()
  from (values (1,'ann'), (2,'ben')) v(n, h);
update public.profiles set onboarding_complete = true where id::text like '5d000000%';

select pg_temp.as_user(pg_temp.u(1));
insert into public.communities (slug, name, subject, visibility, owner_id) values
  ('es-food', 'ES Food', 'food', 'public', pg_temp.u(1)), ('es-secret', 'ES Secret', 'food', 'private', pg_temp.u(1));
select pg_temp.must_fail('a subject outside the list is refused', $$update public.communities set subject = 'nonsense' where slug = 'es-food'$$, 'communities_subject_check');
select pg_temp.say(pg_temp.p(1), 'es-food', '  Which   dish would you cook first? ', '');
select pg_temp.say(pg_temp.p(2), 'es-secret', 'A secret dish nobody knows', 'quiet');
select pg_temp.check('a title alone is enough, and its spaces are tidied', (select title = 'Which dish would you cook first?' and content = '' from public.transmissions where id = pg_temp.p(1)));
select pg_temp.must_fail('a short title is refused', $$select pg_temp.say(pg_temp.p(3), 'es-food', 'Hey', 'text')$$, '5 to 200');
select pg_temp.must_fail('a title needs a community', $$select public.publish_posts('[{"id":"5d100000-0000-4000-8000-000000000004","content":"x"}]', '{"title":"A title in the open"}')$$, 'community');
select pg_temp.must_fail('a title cannot be changed later', $$update public.transmissions set title = 'Something else entirely' where id = pg_temp.p(1)$$, 'permission denied');
select pg_temp.must_fail('an empty post is still refused', $$select pg_temp.say(pg_temp.p(5), 'es-food', null, '')$$, 'needs text');

select pg_temp.as_anon();
select pg_temp.check('a topic page shows its discussions with their titles',
  exists (select 1 from jsonb_array_elements(public.subject_feed('food', 'new') -> 'items') x where x ->> 'title' = 'Which dish would you cook first?'));
select pg_temp.check('and nothing from another subject', not exists (select 1 from jsonb_array_elements(public.subject_feed('music', _limit => 50) -> 'items') x where x ->> 'id' = pg_temp.p(1)::text));
select pg_temp.check('a private community never reaches the topic pages',
  not exists (select 1 from jsonb_array_elements(public.subject_feed(null, 'new', 0, 50) -> 'items') x where x ->> 'id' = pg_temp.p(2)::text)
  and not exists (select 1 from jsonb_array_elements(public.list_communities(_subject => 'food') -> 'items') x where x ->> 'slug' = 'es-secret')
  and (public.get_subjects() #>> '{food,communities}')::int = (select count(*) from public.communities where subject = 'food' and visibility <> 'private' and status = 'active'));
select pg_temp.check('communities can be listed by subject', exists (select 1 from jsonb_array_elements(public.list_communities(_subject => 'food') -> 'items') x where x ->> 'slug' = 'es-food' and x ->> 'subject' = 'food')
  and not exists (select 1 from jsonb_array_elements(public.list_communities(_subject => 'music', _limit => 50) -> 'items') x where x ->> 'slug' = 'es-food'));
select pg_temp.check('the call the earlier site makes still works', jsonb_typeof(public.list_communities(_tab => 'trending', _q => null, _topic => null, _limit => 5, _offset => 0) -> 'items') = 'array');
select pg_temp.check('search finds the words of a title', exists (select 1 from jsonb_array_elements(public.search_posts('dish cook first') -> 'items') x where x ->> 'id' = pg_temp.p(1)::text));

select pg_temp.as_user(pg_temp.u(2));
select public.create_transmission(pg_temp.p(6), 'Soup', _parent_id => pg_temp.p(1));
select pg_temp.must_fail('a reply has no title', $$select public.create_transmission(pg_temp.p(7), 'Soup', _parent_id => pg_temp.p(1), _title => 'Soup, obviously')$$, 'title');
select pg_temp.as_user(pg_temp.u(1));
select public.delete_transmission(pg_temp.p(1));
select pg_temp.as_owner();
select pg_temp.check('deleting a discussion with replies deletes its title too', (select title is null and deleted_at is not null from public.transmissions where id = pg_temp.p(1)));
select pg_temp.check('moderators read the title', private.admin_content_json(t) ->> 'content' = E'A secret dish nobody knows\n\nquiet') from public.transmissions t where id = pg_temp.p(2);

-- The desk: a community question goes to its community with its title; without the community it is not asked.
insert into public.communities (slug, name, subject, visibility, owner_id) select 'travel', 'ES Travel', 'travel', 'public', pg_temp.u(1) where not exists (select 1 from public.communities where slug = 'travel');
delete from public.guide_shares where ref like 'note:%';
create temp table t_ask as select private.official_post('question') as id from generate_series(1, 60);
select pg_temp.check('the Alienbook page asks each community its own questions', (select count(distinct t.title) = 2 and bool_and(p.handle = 'alienbook')
  from t_ask a join public.transmissions t on t.id = a.id join public.communities c on c.id = t.community_id join public.profiles p on p.id = t.author_id where c.slug = 'travel'));
select pg_temp.check('a question without its community is not asked', not exists (select 1 from t_ask a join public.guide_shares s on s.transmission_id = a.id
  join private.official_notes n on 'note:' || n.ref = s.ref where n.room is not null and not exists (select 1 from public.communities c where c.slug = n.room and c.status = 'active')));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'every subject tests failed'; end if; end $$;
rollback;
