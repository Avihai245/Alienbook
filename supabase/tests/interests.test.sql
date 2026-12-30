-- For you learns what each being likes (20261230220000): behaviour, privacy and permission tests.
-- NON-PRODUCTION databases only. One transaction, rolled back.
begin;
set client_min_messages = warning;
create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create function pg_temp.check(_n text, _ok boolean, _d text default null) returns void language sql as $$ insert into t_results values (_n, coalesce(_ok, false), _d) $$;
create function pg_temp.must_fail(_n text, _q text, _like text) returns void language plpgsql as $$
begin execute _q; insert into t_results values (_n, false, 'did not fail');
exception when others then insert into t_results values (_n, sqlerrm ilike '%' || _like || '%', sqlerrm); end $$;
create function pg_temp.as_user(_id uuid) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', jsonb_build_object('sub', _id, 'role', 'authenticated')::text, true); set local role authenticated; end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$ begin reset role; perform set_config('request.jwt.claims', '', true); end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- fixtures: a tiny network. ann, ben and cy read; dee (dreams) and sol (space) write
insert into auth.users (id, email, email_confirmed_at, created_at, raw_user_meta_data)
select ('5000000' || n || '-0000-4000-8000-000000000000')::uuid, 'int' || n || '@x.test', now(), now() - interval '60 days', jsonb_build_object('handle', 'int_' || n)
  from generate_series(1, 5) n;
update public.profiles set created_at = now() - interval '60 days', onboarding_complete = true, account_status = 'active' where id::text like '5000000_-0000-4000-8000-000000000000';
create function pg_temp.u(_n integer) returns uuid language sql immutable as $$ select ('5000000' || _n || '-0000-4000-8000-000000000000')::uuid $$;
create function pg_temp.p(_kind text, _n integer) returns uuid language sql immutable as $$
  select ((case _kind when 'dream' then '5a' when 'space' then '5b' when 'plain' then '5c' else '5d' end) || lpad(_n::text, 6, '0') || '-0000-4000-8000-000000000000')::uuid $$;
insert into public.transmissions (id, author_id, content, created_at)
select pg_temp.p('dream', n), pg_temp.u(4), 'A lucid dream again, number ' || n, now() - make_interval(hours => 5 + 20 * n) from generate_series(1, 12) n
union all select pg_temp.p('space', n), pg_temp.u(5), 'A photo of Jupiter by Hubble, number ' || n, now() - make_interval(hours => 5 + 20 * n) from generate_series(1, 12) n
union all select pg_temp.p('plain', n), pg_temp.u(4), 'hello there ' || n, now() - make_interval(hours => 5 + 20 * n) from generate_series(1, 3) n;
insert into public.transmissions (id, author_id, content, created_at, visibility) values
  (pg_temp.p('priv', 1), pg_temp.u(4), 'a private dream', now() - interval '3 hours', 'followers');
create function pg_temp.ids(_n integer) returns table (id uuid, rn bigint, reason text) language sql as $$
  select (f.post).id, row_number() over (order by f.pos), f.reason from private.for_you((select auth.uid())) f order by f.pos limit _n $$;
create function pg_temp.pct(_kind text, _n integer) returns numeric language sql as $$
  select count(*) filter (where i.id::text like (case _kind when 'dream' then '5a%' else '5b%' end))::numeric from pg_temp.ids(_n) i $$;
create function pg_temp.s(_t text) returns numeric language sql as $$
  select (x ->> 'score')::numeric from jsonb_array_elements(public.my_interests() -> 'topics') x where x ->> 'key' = _t $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.check('posts are matched to subjects when written',
  (select array_agg(topic) = '{dreams}' from private.transmission_topics where transmission_id = pg_temp.p('dream', 1))
  and (select array_agg(topic) = '{space}' from private.transmission_topics where transmission_id = pg_temp.p('space', 1))
  and not exists (select 1 from private.transmission_topics where transmission_id = pg_temp.p('plain', 1)));
select pg_temp.check('the #FrequencyCard tag is not a subject', private.interests_of(E'Say hi\n\n#FrequencyCard') = '{}');
update public.transmissions set content = 'About Saturn now' where id = pg_temp.p('plain', 3);
select pg_temp.check('an edited post is matched again', (select array_agg(topic) = '{space}' from private.transmission_topics where transmission_id = pg_temp.p('plain', 3)));

-- 1. nothing known yet: no subject is favoured
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('a new being has no interests, and For you says so', (select bool_and((x ->> 'score')::numeric = 0) from jsonb_array_elements(public.my_interests() -> 'topics') x)
  and not exists (select 1 from pg_temp.ids(50) where reason = 'interest'));

-- 2. a few likes change the next page; two beings see different pages from the same posts
select public.toggle_reaction(pg_temp.p('dream', n), 'resonate') from generate_series(1, 3) n;
select pg_temp.check('three likes teach a subject', pg_temp.s('dreams') > 0.3 and pg_temp.s('space') = 0, pg_temp.s('dreams')::text);
create temp table t_ann as select * from pg_temp.ids(50);
select pg_temp.as_user(pg_temp.u(2));
select public.toggle_reaction(pg_temp.p('space', n), 'resonate') from generate_series(1, 3) n;
create temp table t_ben as select * from pg_temp.ids(50);
select pg_temp.as_owner();
create function pg_temp.avgpos(_t regclass, _like text) returns numeric language plpgsql as $$ declare r numeric; begin execute format('select avg(rn) from %s where id::text like %L', _t, _like) into r; return r; end $$;
select pg_temp.check('who likes dreams sees dreams first', pg_temp.avgpos('t_ann', '5a%') < pg_temp.avgpos('t_ann', '5b%'), pg_temp.avgpos('t_ann', '5a%') || ' vs ' || pg_temp.avgpos('t_ann', '5b%'));
select pg_temp.check('who likes space sees space first', pg_temp.avgpos('t_ben', '5b%') < pg_temp.avgpos('t_ben', '5a%'), pg_temp.avgpos('t_ben', '5b%') || ' vs ' || pg_temp.avgpos('t_ben', '5a%'));
select pg_temp.check('the other subject is still there, so nobody is locked in', (select count(*) >= 1 from t_ann where rn <= 10 and id::text like '5b%'));
select pg_temp.check('the reason says it is an interest', exists (select 1 from t_ann where reason = 'interest'));
select pg_temp.check('a followers-only post never appears through interests', not exists (select 1 from t_ann where id = pg_temp.p('priv', 1)));

-- 3. "Not interested" and explicit choices
select pg_temp.as_user(pg_temp.u(3));
select public.toggle_reaction(pg_temp.p('space', n), 'dissonance') from generate_series(1, 2) n;
select pg_temp.check('"Not interested" lowers the subject', pg_temp.s('space') < -0.2, pg_temp.s('space')::text);
select public.toggle_reaction(pg_temp.p('space', n), 'dissonance', null, false) from generate_series(1, 2) n;
select pg_temp.check('undoing it undoes the lesson', pg_temp.s('space') = 0);
select public.set_interests('{"space": 1, "dreams": -1}');
select pg_temp.check('chosen subjects lead before any like: most of the first five, not all', pg_temp.pct('space', 5) between 3 and 4, pg_temp.pct('space', 5)::text);
select pg_temp.check('subjects asked for less of go last', (select min(rn) from pg_temp.ids(50) where id::text like '5a%') > 5);
select public.set_interests('{"space": 0, "dreams": 0}');
select pg_temp.check('a choice can be taken back', pg_temp.s('space') = 0 and not (public.my_interests() ->> 'chosen')::boolean);
select pg_temp.must_fail('unknown subjects are refused', $$select public.set_interests('{"nope": 1}')$$, 'invalid');
select pg_temp.must_fail('unknown values are refused', $$select public.set_interests('{"space": 9}')$$, 'invalid');

-- 4. reading counts, a little, with a daily ceiling
select public.record_interest('read', array[pg_temp.p('dream', 1), pg_temp.p('dream', 2)]);
select pg_temp.check('really reading posts counts less than liking them', pg_temp.s('dreams') between 0.1 and 0.3, pg_temp.s('dreams')::text);
select public.record_interest('open', '{}', array['ancient']);
select pg_temp.check('opening an article counts', pg_temp.s('ancient') > 0.1);
select public.record_interest('more', '{}', array['ancient']) from generate_series(1, 20);
select public.record_interest('nonsense', '{}', array['sound']);
select pg_temp.as_owner();
select pg_temp.check('one day adds at most 8 points per subject', (select weight = 8 from private.interest_signals where user_id = pg_temp.u(3) and topic = 'ancient'));
select pg_temp.check('an unknown signal is ignored', not exists (select 1 from private.interest_signals where topic = 'sound' and user_id = pg_temp.u(3)));

-- 5. scrolling past
insert into public.post_views (transmission_id, viewer_id) select pg_temp.p('space', n), pg_temp.u(1) from generate_series(1, 12) n;
insert into public.post_views (transmission_id, viewer_id) select pg_temp.p('dream', n), pg_temp.u(1) from generate_series(1, 3) n;
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('a subject scrolled past while others are liked sinks softly', pg_temp.s('space') < 0 and pg_temp.s('space') > -0.5, pg_temp.s('space')::text);
select pg_temp.check('older unseen posts of a loved subject still rank above seen ones',
  (select min(rn) from pg_temp.ids(50) where id = pg_temp.p('dream', 6)) < (select min(rn) from pg_temp.ids(50) where id = pg_temp.p('space', 2)));

-- 6. control and privacy
select public.set_interest_learning(false);
select pg_temp.check('switched off: nothing is learned or used', not (public.my_interests() ->> 'on')::boolean and pg_temp.s('dreams') = 0
  and not exists (select 1 from pg_temp.ids(50) where reason = 'interest'));
select public.record_interest('more', '{}', array['sound']);
select public.set_interest_learning(true);
select pg_temp.check('while off, reading was not recorded', pg_temp.s('sound') = 0);
select public.reset_interests();
select pg_temp.check('"Start over" forgets earlier likes too', pg_temp.s('dreams') = 0);
select pg_temp.check('the download of my data has my interests', public.export_my_data() ? 'interests');
select pg_temp.must_fail('nobody reads another being''s interests', format($$select * from private.viewer_interests(%L)$$, pg_temp.u(2)), 'permission denied');
select pg_temp.must_fail('scores are not callable', format($$select * from private.interest_scores(%L)$$, pg_temp.u(2)), 'permission denied');
select pg_temp.must_fail('the tables are closed', $$select * from private.interest_signals$$, 'permission denied');

-- 7. Beams
select pg_temp.as_owner();
insert into public.transmissions (id, author_id, content, created_at)
select pg_temp.p('card', 10 + n), pg_temp.u(4), 'What did you dream last night? ' || n || E'\n\n#FrequencyCard', now() - make_interval(hours => 30 + n) from generate_series(1, 4) n
union all select pg_temp.p('card', 20 + n), pg_temp.u(5), 'Saturn has 274 moons. ' || n || E'\n\n#FrequencyCard', now() - make_interval(hours => 1 + n) from generate_series(1, 4) n;
select pg_temp.as_user(pg_temp.u(2));
create temp table t_b as select (x.v ->> 'id') as id, x.n from jsonb_array_elements(public.get_beams(50) -> 'items') with ordinality x(v, n);
select pg_temp.as_user(pg_temp.u(3));
select public.set_interests('{"dreams": 1, "space": -1}');
create temp table t_b2 as select (x.v ->> 'id') as id, x.n from jsonb_array_elements(public.get_beams(50) -> 'items') with ordinality x(v, n);
select pg_temp.as_owner();
select pg_temp.check('Beams differ by taste too',
  (select avg(n) from t_b where id like '5d00002%') < (select avg(n) from t_b where id like '5d00001%')
  and (select avg(n) from t_b2 where id like '5d00001%') < (select avg(n) from t_b2 where id like '5d00002%'));
select set_config('request.jwt.claims', '{"role":"anon"}', true); set local role anon;
select pg_temp.check('guests get Beams and For you', jsonb_array_length(public.get_beams(5) -> 'items') = 5 and jsonb_array_length(public.get_feed('best', 5) -> 'items') = 5);
select pg_temp.must_fail('guests have no interests', $$select public.set_interests('{"space": 1}')$$, 'permission denied');
select pg_temp.as_owner();

-- 8. Who to follow: beings who write about what you like
select pg_temp.as_user(pg_temp.u(3));
create temp table t_s as select x.v ->> 'handle' as h, x.n from jsonb_array_elements(public.suggest_beings(30)) with ordinality x(v, n);
select pg_temp.as_owner();
select pg_temp.check('Who to follow prefers who writes about what I like', (select n from t_s where h = 'int_4') < coalesce((select n from t_s where h = 'int_5'), 999));

select case when ok then ' PASS  ' else ' FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select count(*) filter (where ok) || ' passed, ' || count(*) filter (where not ok) || ' failed' from t_results;
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'FAIL: % interest checks failed', (select string_agg(name, '; ') from t_results where not ok); end if; end $$;
rollback;
