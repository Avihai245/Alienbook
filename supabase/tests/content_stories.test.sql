-- Content & stories (20261130000400): story views, atomic post+poll, glyph change, mention regex,
-- image descriptions, thread notifications.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/content_stories.test.sql
begin;
set client_min_messages = warning;

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to anon, authenticated;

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
create function pg_temp.keep(_k text, _v jsonb) returns void language sql as $$
  insert into t_out values (_k, _v) on conflict (k) do update set v = excluded.v;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures (as postgres) ──────────────────────────────────────────────
-- 1 ann (author) · 2 ben · 3 cy · 4 dee (stranger) · 5 eve (blocked later) · 6 fay (mutes / prefs)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('4c000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'cs_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'cs_' || h)::jsonb, now(), now()
  from (values (1,'ann'), (2,'ben'), (3,'cy'), (4,'dee'), (5,'eve'), (6,'fay')) v(n, h);
update public.profiles set onboarding_complete = true where id::text like '4c000000-0000-4000-8000-00000000000%';
insert into public.follows (follower_id, following_id) values
  ('4c000000-0000-4000-8000-000000000002', '4c000000-0000-4000-8000-000000000001');   -- ben follows ann

-- ═══ 1. story views ═════════════════════════════════════════════════════
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select pg_temp.keep('burst', public.create_transmission('4c100000-0000-4000-8000-000000000001', 'cs public burst', _is_burst => true));
select pg_temp.keep('fburst', public.create_transmission('4c100000-0000-4000-8000-000000000002', 'cs followers burst', _visibility => 'followers', _is_burst => true));
select pg_temp.keep('plain', public.create_transmission('4c100000-0000-4000-8000-000000000003', 'cs plain post'));
select pg_temp.keep('own_view', public.record_story_view('4c100000-0000-4000-8000-000000000001'));
select pg_temp.as_owner();
select pg_temp.check('burst: created through the RPC with a server-set 24h expiry',
  (select is_burst and expires_at between now() + interval '23 hours' and now() + interval '25 hours'
     from public.transmissions where id = '4c100000-0000-4000-8000-000000000001'));
select pg_temp.check('story view: the author''s own view is not recorded',
  (select v ->> 'recorded' = 'false' from t_out where k = 'own_view')
  and not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000001'));

select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select pg_temp.keep('ben_seen_before', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');
select pg_temp.keep('ben_view1', public.record_story_view('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ben_view2', public.record_story_view('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ben_view_f', public.record_story_view('4c100000-0000-4000-8000-000000000002'));
select pg_temp.keep('ben_view_plain', public.record_story_view('4c100000-0000-4000-8000-000000000003'));
select pg_temp.keep('ben_view_missing', public.record_story_view('4c1fffff-0000-4000-8000-000000000003'));
select pg_temp.keep('ben_seen_after', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');
select pg_temp.keep('ben_rows', (select coalesce(jsonb_agg(viewer_id), '[]') from public.story_views));
select pg_temp.must_fail('story views: a viewer cannot read the viewer list (RPC)',
  $$select public.get_story_viewers('4c100000-0000-4000-8000-000000000001')$$, 'only the author');
select pg_temp.must_fail('story views: rows cannot be inserted directly',
  $$insert into public.story_views (transmission_id, viewer_id) values ('4c100000-0000-4000-8000-000000000003', '4c000000-0000-4000-8000-000000000002')$$, 'permission denied');
select pg_temp.must_fail('story views: rows cannot be forged for another being',
  $$insert into public.story_views (transmission_id, viewer_id) values ('4c100000-0000-4000-8000-000000000001', '4c000000-0000-4000-8000-000000000004')$$, 'permission denied');
select pg_temp.must_fail('story views: rows cannot be deleted by the viewer',
  $$delete from public.story_views where viewer_id = '4c000000-0000-4000-8000-000000000002'$$, 'permission denied');
select pg_temp.must_fail('story views: timestamps cannot be rewritten',
  $$update public.story_views set viewed_at = now() - interval '1 day'$$, 'permission denied');

select pg_temp.as_user('4c000000-0000-4000-8000-000000000003');
select pg_temp.keep('cy_view1', public.record_story_view('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('cy_view_f', public.record_story_view('4c100000-0000-4000-8000-000000000002'));   -- cy does not follow ann
select pg_temp.keep('cy_rows', (select coalesce(jsonb_agg(viewer_id), '[]') from public.story_views));
select pg_temp.keep('cy_story', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');

select pg_temp.as_user('4c000000-0000-4000-8000-000000000005');
select pg_temp.keep('eve_view1', public.record_story_view('4c100000-0000-4000-8000-000000000001'));

select pg_temp.as_anon();
select pg_temp.must_fail('story views: guests cannot record a view', $$select public.record_story_view('4c100000-0000-4000-8000-000000000001')$$, 'permission denied');
select pg_temp.must_fail('story views: guests cannot read the table', $$select count(*) from public.story_views$$, 'permission denied');
select pg_temp.must_fail('story views: guests cannot read the viewer list', $$select public.get_story_viewers('4c100000-0000-4000-8000-000000000001')$$, 'permission denied');
select pg_temp.keep('anon_story', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');

select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select pg_temp.keep('ann_viewers', public.get_story_viewers('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ann_viewers_f', public.get_story_viewers('4c100000-0000-4000-8000-000000000002'));
select pg_temp.keep('ann_page1', public.get_story_viewers('4c100000-0000-4000-8000-000000000001', 2));
select pg_temp.keep('ann_page2', public.get_story_viewers('4c100000-0000-4000-8000-000000000001', 2,
  ((select v from t_out where k = 'ann_page1') -> 'next' ->> 'before')::timestamptz, ((select v from t_out where k = 'ann_page1') -> 'next' ->> 'before_id')::uuid));
select pg_temp.keep('ann_rows', (select coalesce(jsonb_agg(viewer_id), '[]') from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ann_story', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');
select pg_temp.must_fail('story views: the viewer list of a plain post does not exist',
  $$select public.get_story_viewers('4c100000-0000-4000-8000-000000000003')$$, 'only the author');

select pg_temp.as_owner();
select pg_temp.check('story view: first view is recorded, the second is a no-op',
  (select (select v from t_out where k = 'ben_view1') = '{"recorded":true,"first":true}'::jsonb and (select v from t_out where k = 'ben_view2') = '{"recorded":true,"first":false}'::jsonb));
select pg_temp.check('story view: exactly one row per viewer per story',
  (select count(*) = 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000001' and viewer_id = '4c000000-0000-4000-8000-000000000002'));
select pg_temp.check('story view: server-set timestamp',
  (select bool_and(viewed_at between now() - interval '1 minute' and now() + interval '1 second') from public.story_views where transmission_id::text like '4c100000%'));
select pg_temp.check('story view: a follower''s view of a followers-only burst is recorded',
  (select v ->> 'recorded' = 'true' from t_out where k = 'ben_view_f'));
select pg_temp.check('story view: no view for a burst the caller cannot see (followers-only, stranger)',
  (select v ->> 'recorded' = 'false' from t_out where k = 'cy_view_f')
  and not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000002' and viewer_id = '4c000000-0000-4000-8000-000000000003'));
select pg_temp.check('story view: a plain post or an unknown id records nothing',
  (select (select v ->> 'recorded' from t_out where k = 'ben_view_plain') = 'false' and (select v ->> 'recorded' from t_out where k = 'ben_view_missing') = 'false')
  and not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000003'));
select pg_temp.check('seen state: false before viewing, true after, never a count for the viewer',
  (select (select v from t_out where k = 'ben_seen_before') = '{"seen":false,"views":null}'::jsonb and (select v from t_out where k = 'ben_seen_after') = '{"seen":true,"views":null}'::jsonb),
  (select string_agg(k || '=' || v::text, ' ') from t_out where k like 'ben_seen%'));
select pg_temp.check('seen state: guests get seen=false and no count',
  (select v = '{"seen":false,"views":null}'::jsonb from t_out where k = 'anon_story'));
select pg_temp.check('table: a viewer reads only their own rows',
  (select (select v from t_out where k = 'ben_rows') = '["4c000000-0000-4000-8000-000000000002", "4c000000-0000-4000-8000-000000000002"]'::jsonb
      and (select v from t_out where k = 'cy_rows') = '["4c000000-0000-4000-8000-000000000003"]'::jsonb),
  (select string_agg(k || '=' || v::text, ' ') from t_out where k in ('ben_rows', 'cy_rows')));
select pg_temp.check('table: the author reads every viewer of their story',
  (select jsonb_array_length(v) = 3 from t_out where k = 'ann_rows'));
select pg_temp.check('viewer list: the author gets the exact count and every viewer, newest first',
  (select (v ->> 'count')::int = 3 and jsonb_array_length(v -> 'items') = 3
      and (v -> 'items' -> 0 ->> 'handle') = 'cs_eve' and (v -> 'items' -> 2 ->> 'handle') = 'cs_ben'
      and (v -> 'items' -> 0 ->> 'viewed_at') is not null and v -> 'next' = 'null'::jsonb from t_out where k = 'ann_viewers'),
  (select v::text from t_out where k = 'ann_viewers'));
select pg_temp.check('viewer list: keyset paging returns each viewer once',
  (select jsonb_array_length(p1.v -> 'items') = 2 and jsonb_array_length(p2.v -> 'items') = 1 and p2.v -> 'next' = 'null'::jsonb
      and (p2.v -> 'items' -> 0 ->> 'handle') = 'cs_ben' from t_out p1, t_out p2 where p1.k = 'ann_page1' and p2.k = 'ann_page2'));
select pg_temp.check('viewer list: followers-only burst lists only the follower',
  (select (v ->> 'count')::int = 1 and (v -> 'items' -> 0 ->> 'handle') = 'cs_ben' from t_out where k = 'ann_viewers_f'));
select pg_temp.check('post_json: the author sees the view count on their own burst',
  (select v = '{"seen":true,"views":3}'::jsonb from t_out where k = 'ann_story'), (select v::text from t_out where k = 'ann_story'));

-- blocked pair: eve viewed, then ann blocks eve → eve disappears from count, list and table for ann
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.set_block('4c000000-0000-4000-8000-000000000005', true);
select pg_temp.keep('ann_viewers_blocked', public.get_story_viewers('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ann_rows_blocked', (select coalesce(jsonb_agg(viewer_id), '[]') from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ann_story_blocked', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post' -> 'story');
select pg_temp.keep('burst2', public.create_transmission('4c100000-0000-4000-8000-000000000004', 'cs second burst', _is_burst => true));
select pg_temp.as_user('4c000000-0000-4000-8000-000000000005');
select pg_temp.keep('eve_view_after_block', public.record_story_view('4c100000-0000-4000-8000-000000000004'));
select pg_temp.as_owner();
select pg_temp.check('blocked pair: excluded from count and list',
  (select (v ->> 'count')::int = 2 and not exists (select 1 from jsonb_array_elements(v -> 'items') i where i ->> 'handle' = 'cs_eve') from t_out where k = 'ann_viewers_blocked'),
  (select v::text from t_out where k = 'ann_viewers_blocked'));
select pg_temp.check('blocked pair: excluded from the table for the author and from post_json',
  (select jsonb_array_length(v) = 2 from t_out where k = 'ann_rows_blocked') and (select (v ->> 'views')::int = 2 from t_out where k = 'ann_story_blocked'));
select pg_temp.check('blocked pair: a blocked being cannot record a view',
  (select v ->> 'recorded' = 'false' from t_out where k = 'eve_view_after_block')
  and not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000004'));

-- rail + expiry
select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select pg_temp.keep('ben_rail', public.get_bursts());
select pg_temp.as_owner();
update public.transmissions set expires_at = now() - interval '1 minute' where id = '4c100000-0000-4000-8000-000000000001';
select pg_temp.as_user('4c000000-0000-4000-8000-000000000004');
select pg_temp.keep('dee_view_expired', public.record_story_view('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('dee_thread_expired', public.get_thread('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('dee_rail', public.get_bursts());
select pg_temp.must_fail('archive: another being cannot list my bursts through the viewer RPC',
  $$select public.get_story_viewers('4c100000-0000-4000-8000-000000000001')$$, 'only the author');
select pg_temp.keep('dee_archive', public.get_my_bursts());
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select pg_temp.keep('ann_rail', public.get_bursts());
select pg_temp.keep('ann_archive', public.get_my_bursts());
select pg_temp.keep('ann_viewers_expired', public.get_story_viewers('4c100000-0000-4000-8000-000000000001'));
select pg_temp.keep('ann_thread_expired', public.get_thread('4c100000-0000-4000-8000-000000000001') -> 'post');
select pg_temp.as_anon();
select pg_temp.must_fail('archive: guests cannot call get_my_bursts', $$select public.get_my_bursts()$$, 'permission denied');
select pg_temp.as_owner();
select pg_temp.check('rail: a follower sees the live bursts with their seen state (followers-only included)',
  (select count(*) filter (where b ->> 'id' = '4c100000-0000-4000-8000-000000000001' and b -> 'story' ->> 'seen' = 'true') = 1
      and count(*) filter (where b ->> 'id' = '4c100000-0000-4000-8000-000000000002') = 1
      and count(*) filter (where b ->> 'id' = '4c100000-0000-4000-8000-000000000004' and b -> 'story' ->> 'seen' = 'false') = 1
      and bool_and(b -> 'story' ->> 'views' is null)
     from t_out, jsonb_array_elements(v) b where k = 'ben_rail' and b ->> 'author_id' = '4c000000-0000-4000-8000-000000000001'));
select pg_temp.check('expiry: no view is recorded for an expired story',
  (select v ->> 'recorded' = 'false' from t_out where k = 'dee_view_expired')
  and not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000001' and viewer_id = '4c000000-0000-4000-8000-000000000004'));
select pg_temp.check('expiry: the deep link is unavailable to others, the rail drops it',
  (select v -> 'post' = 'null'::jsonb from t_out where k = 'dee_thread_expired')
  and (select not exists (select 1 from jsonb_array_elements(v) b where b ->> 'id' = '4c100000-0000-4000-8000-000000000001') from t_out where k = 'dee_rail')
  and (select not exists (select 1 from jsonb_array_elements(v) b where b ->> 'visibility' = 'followers' and b ->> 'author_id' = '4c000000-0000-4000-8000-000000000001') from t_out where k = 'dee_rail'));
select pg_temp.check('expiry: the author''s rail drops it, the archive keeps it with its viewers',
  (select not exists (select 1 from jsonb_array_elements(v) b where b ->> 'id' = '4c100000-0000-4000-8000-000000000001') from t_out where k = 'ann_rail')
  and (select exists (select 1 from jsonb_array_elements(v -> 'items') b where b ->> 'id' = '4c100000-0000-4000-8000-000000000001' and (b -> 'story' ->> 'views')::int = 2) from t_out where k = 'ann_archive')
  and (select (v ->> 'count')::int = 2 from t_out where k = 'ann_viewers_expired')
  and (select v ->> 'id' = '4c100000-0000-4000-8000-000000000001' from t_out where k = 'ann_thread_expired'));
select pg_temp.check('rail: own bursts come first',
  (select v -> 0 ->> 'author_id' = '4c000000-0000-4000-8000-000000000001' from t_out where k = 'ann_rail'));
select pg_temp.check('archive: lists only the caller''s bursts',
  (select not exists (select 1 from jsonb_array_elements(v -> 'items') b where b ->> 'author_id' <> '4c000000-0000-4000-8000-000000000004') from t_out where k = 'dee_archive'));
-- deleting a story removes its views; deleting a viewer removes theirs
delete from public.transmissions where id = '4c100000-0000-4000-8000-000000000002';
select pg_temp.check('cascade: deleting a story deletes its views',
  not exists (select 1 from public.story_views where transmission_id = '4c100000-0000-4000-8000-000000000002'));

-- ═══ 2. atomic post + poll ══════════════════════════════════════════════
select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select pg_temp.keep('poll1', public.create_transmission('4c200000-0000-4000-8000-000000000001', 'cs poll question', _poll_options => array[' yes ', 'no', 'maybe'], _poll_closes_at => now() + interval '3 days'));
select pg_temp.keep('poll1_retry', public.create_transmission('4c200000-0000-4000-8000-000000000001', 'cs poll question', _poll_options => array['yes', 'no', 'maybe'], _poll_closes_at => now() + interval '3 days'));
select pg_temp.must_fail('atomic poll: one option is rejected',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000002', 'cs bad poll', _poll_options => array['only'])$$, '2.4 options');
select pg_temp.must_fail('atomic poll: an empty option is rejected',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000003', 'cs bad poll', _poll_options => array['a', '  '])$$, 'cannot be empty');
select pg_temp.must_fail('atomic poll: five options are rejected',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000004', 'cs bad poll', _poll_options => array['a','b','c','d','e'])$$, '2.4 options');
select pg_temp.must_fail('atomic poll: a reply cannot carry a poll',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000005', 'cs bad poll', _parent_id => '4c100000-0000-4000-8000-000000000003', _poll_options => array['a','b'])$$, 'replies cannot');
select pg_temp.must_fail('atomic poll: a burst cannot carry a poll',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000006', 'cs bad poll', _is_burst => true, _poll_options => array['a','b'])$$, 'burst cannot');
select pg_temp.must_fail('create_transmission: an id that belongs to someone else is refused',
  $$select public.create_transmission('4c100000-0000-4000-8000-000000000003', 'cs hijack')$$, 'already in use');
select pg_temp.must_fail('create_transmission: empty posts are still rejected by the trigger',
  $$select public.create_transmission('4c200000-0000-4000-8000-000000000007', '   ')$$, 'needs text');
select pg_temp.keep('reply1', public.create_transmission('4c200000-0000-4000-8000-000000000008', 'cs reply via rpc', _parent_id => '4c100000-0000-4000-8000-000000000003', _is_burst => true));
select pg_temp.as_anon();
select pg_temp.must_fail('create_transmission: guests cannot post', $$select public.create_transmission(null, 'cs anon')$$, 'permission denied');
select pg_temp.as_owner();
select pg_temp.check('atomic poll: post and poll exist together',
  (select t.post_type = 'poll' and t.author_id = '4c000000-0000-4000-8000-000000000002'
      and (select count(*) from public.polls p where p.transmission_id = t.id) = 1
      and (select array_agg(o.label order by o.position) from public.polls p join public.poll_options o on o.poll_id = p.id where p.transmission_id = t.id) = array['yes', 'no', 'maybe']
     from public.transmissions t where t.id = '4c200000-0000-4000-8000-000000000001'));
select pg_temp.check('atomic poll: a retry with the same id creates nothing new',
  (select v = '{"id":"4c200000-0000-4000-8000-000000000001","duplicate":true}'::jsonb from t_out where k = 'poll1_retry')
  and (select count(*) = 1 from public.transmissions where content = 'cs poll question')
  and (select count(*) = 1 from public.polls where transmission_id = '4c200000-0000-4000-8000-000000000001'));
select pg_temp.check('atomic poll: a rejected poll leaves no orphan post',
  not exists (select 1 from public.transmissions where content = 'cs bad poll'));
select pg_temp.check('create_transmission: the foreign post is untouched',
  (select content = 'cs plain post' and author_id = '4c000000-0000-4000-8000-000000000001' from public.transmissions where id = '4c100000-0000-4000-8000-000000000003'));
select pg_temp.check('create_transmission: replies go through the same trigger (thread fields, never a burst)',
  (select parent_id = '4c100000-0000-4000-8000-000000000003' and root_author_id = '4c000000-0000-4000-8000-000000000001' and not is_burst and expires_at is null
     from public.transmissions where id = '4c200000-0000-4000-8000-000000000008'));

-- ═══ 3. reaction glyph change ═══════════════════════════════════════════
select pg_temp.as_user('4c000000-0000-4000-8000-000000000003');
select pg_temp.keep('r1', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'ignite', true));
select pg_temp.keep('r2', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'awe', true));
select pg_temp.keep('r2_rows', (select to_jsonb(count(*)) from public.reactions where transmission_id = '4c100000-0000-4000-8000-000000000003' and user_id = '4c000000-0000-4000-8000-000000000003' and type = 'resonate'));
select pg_temp.keep('r3', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'laugh', null));
select pg_temp.keep('r4', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'laugh', true));
select pg_temp.keep('r5', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'laugh', null));
select pg_temp.keep('r6', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'awe', false));
select pg_temp.keep('r7', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'codex', null, true));
select pg_temp.keep('r8', public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'codex', null, true));
select pg_temp.must_fail('reaction: an unknown glyph is rejected', $$select public.toggle_reaction('4c100000-0000-4000-8000-000000000003', 'resonate', 'skull', true)$$, 'unknown reaction');
select pg_temp.as_owner();
select pg_temp.check('reaction: first glyph is stored',
  (select v -> 'viewer' ->> 'resonate' = 'ignite' and (v -> 'counts' ->> 'resonate')::int = 1 from t_out where k = 'r1'));
select pg_temp.check('reaction: choosing another glyph changes it without changing the count (QA-02)',
  (select v -> 'viewer' ->> 'resonate' = 'awe' and (v -> 'counts' ->> 'resonate')::int = 1 from t_out where k = 'r2')
  and (select v = '1'::jsonb from t_out where k = 'r2_rows'), (select v::text from t_out where k = 'r2'));
select pg_temp.check('reaction: toggle with a different glyph also changes it',
  (select v -> 'viewer' ->> 'resonate' = 'laugh' and (v -> 'counts' ->> 'resonate')::int = 1 from t_out where k = 'r3'));
select pg_temp.check('reaction: on=true with the same glyph is idempotent',
  (select v -> 'viewer' ->> 'resonate' = 'laugh' and (v -> 'counts' ->> 'resonate')::int = 1 from t_out where k = 'r4'));
select pg_temp.check('reaction: toggle with the same glyph removes it',
  (select v -> 'viewer' -> 'resonate' is null and (v -> 'counts' ->> 'resonate')::int = 0 from t_out where k = 'r5'));
select pg_temp.check('reaction: on=false on a missing reaction stays at zero',
  (select (v -> 'counts' ->> 'resonate')::int = 0 from t_out where k = 'r6'));
select pg_temp.check('reaction: codex on=true twice saves once',
  (select (v -> 'counts' ->> 'codex')::int = 1 and v -> 'viewer' ->> 'codex' = 'on' from t_out where k = 'r8')
  and (select resonate_count = 0 and codex_count = 1 from public.transmissions where id = '4c100000-0000-4000-8000-000000000003'));

-- ═══ 4. mentions and hashtags ═══════════════════════════════════════════
select pg_temp.as_owner();
delete from public.notifications where user_id::text like '4c000000-0000-4000-8000-00000000000%';
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.create_transmission('4c300000-0000-4000-8000-000000000001', 'write to support@cs_ben.com or first.last@cs_ben, שלום@cs_ben too');
select public.create_transmission('4c300000-0000-4000-8000-000000000002', 'hello @CS_Ben, (@cs_cy) and @cs_nobody #Tag1 foo#bar #שלום');
select pg_temp.as_owner();
select pg_temp.check('mention regex: an e-mail-like address is not a mention (QA-20)',
  not exists (select 1 from public.mentions where transmission_id = '4c300000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.notifications where type = 'mention' and entity_id = '4c300000-0000-4000-8000-000000000001'));
select pg_temp.check('mention regex: real mentions create rows and one notification each',
  (select array_agg(mentioned_id order by mentioned_id) = array['4c000000-0000-4000-8000-000000000002', '4c000000-0000-4000-8000-000000000003']::uuid[]
     from public.mentions where transmission_id = '4c300000-0000-4000-8000-000000000002')
  and (select count(*) = 2 from public.notifications where type = 'mention' and entity_id = '4c300000-0000-4000-8000-000000000002'));
select pg_temp.check('hashtags: Unicode-aware, glued "#" ignored',
  (select array_agg(tag order by tag) = array['tag1', 'שלום'] from public.transmission_hashtags where transmission_id = '4c300000-0000-4000-8000-000000000002'),
  (select array_agg(tag order by tag)::text from public.transmission_hashtags where transmission_id = '4c300000-0000-4000-8000-000000000002'));
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
update public.transmissions set content = 'hello @cs_ben and now @cs_dee, mail me@cs_cy.org #привет a/#b' where id = '4c300000-0000-4000-8000-000000000002';
update public.transmissions set content = 'hello @cs_ben and now @cs_dee, mail me@cs_cy.org #привет a/#b!' where id = '4c300000-0000-4000-8000-000000000002';
select pg_temp.as_owner();
select pg_temp.check('edit: mentions follow the text (added and removed)',
  (select array_agg(mentioned_id order by mentioned_id) = array['4c000000-0000-4000-8000-000000000002', '4c000000-0000-4000-8000-000000000004']::uuid[]
     from public.mentions where transmission_id = '4c300000-0000-4000-8000-000000000002'));
select pg_temp.check('edit: only the newly mentioned being is notified, once',
  (select count(*) = 1 from public.notifications where type = 'mention' and entity_id = '4c300000-0000-4000-8000-000000000002' and user_id = '4c000000-0000-4000-8000-000000000004')
  and (select count(*) = 1 from public.notifications where type = 'mention' and entity_id = '4c300000-0000-4000-8000-000000000002' and user_id = '4c000000-0000-4000-8000-000000000002'));
select pg_temp.check('edit: hashtags are re-read with the same rule as on insert',
  (select array_agg(tag order by tag) = array['привет'] from public.transmission_hashtags where transmission_id = '4c300000-0000-4000-8000-000000000002'),
  (select array_agg(tag order by tag)::text from public.transmission_hashtags where transmission_id = '4c300000-0000-4000-8000-000000000002'));

-- ═══ 5. image descriptions ══════════════════════════════════════════════
select pg_temp.as_owner();
insert into storage.objects (bucket_id, name) select 'post-media', '4c000000-0000-4000-8000-000000000001/' || f from unnest(array['a.jpg', 'b.jpg']) f;
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.create_transmission('4c400000-0000-4000-8000-000000000001', 'cs alt', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg', 'http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/b.jpg'], array['  A red nebula  ', '']);
select public.create_transmission('4c400000-0000-4000-8000-000000000002', 'cs alt blank', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'], array['   ']);
insert into public.transmissions (id, author_id, content, media_urls, media_alt) values
  ('4c400000-0000-4000-8000-000000000003', '4c000000-0000-4000-8000-000000000001', 'cs alt direct', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'], array[repeat('x', 1000)]);
select pg_temp.must_fail('alt text: longer than 1,000 characters is rejected',
  $$select public.create_transmission('4c400000-0000-4000-8000-000000000004', 'cs alt long', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'], array[repeat('x', 1001)])$$, '1,000 characters');
select pg_temp.must_fail('alt text: more descriptions than media is rejected',
  $$select public.create_transmission('4c400000-0000-4000-8000-000000000005', 'cs alt many', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'], array['a', 'b'])$$, 'match the attached media');
select pg_temp.must_fail('alt text: descriptions without media are rejected',
  $$insert into public.transmissions (author_id, content, media_alt) values ('4c000000-0000-4000-8000-000000000001', 'cs alt none', array['a'])$$, 'match the attached media');
select pg_temp.must_fail('alt text: cannot be rewritten after posting',
  $$update public.transmissions set media_alt = array['changed'] where id = '4c400000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.keep('alt_json', public.get_thread('4c400000-0000-4000-8000-000000000001') -> 'post' -> 'media_alt');
update public.transmissions set media_urls = array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'] where id = '4c400000-0000-4000-8000-000000000001';
select pg_temp.as_owner();
select pg_temp.must_fail('alt text: the table constraint also binds trusted writers',
  $$insert into public.transmissions (author_id, content, media_urls, media_alt) values ('4c000000-0000-4000-8000-000000000001', 'cs alt trusted', array['http://127.0.0.1:54321/storage/v1/object/public/post-media/4c000000-0000-4000-8000-000000000001/a.jpg'], array[repeat('x', 1001)])$$, 'transmissions_media_alt_check');
select pg_temp.check('alt text: stored trimmed, index-aligned, returned by post_json',
  (select v = '["A red nebula", ""]'::jsonb from t_out where k = 'alt_json'), (select v::text from t_out where k = 'alt_json'));
select pg_temp.check('alt text: all-blank descriptions are stored as none; 1,000 characters are accepted',
  (select media_alt = '{}' from public.transmissions where id = '4c400000-0000-4000-8000-000000000002')
  and (select char_length(media_alt[1]) = 1000 from public.transmissions where id = '4c400000-0000-4000-8000-000000000003'));
select pg_temp.check('alt text: cleared when the media changes',
  (select media_alt = '{}' and edited_at is not null from public.transmissions where id = '4c400000-0000-4000-8000-000000000001'));
select pg_temp.check('alt text: a post written without the column (automation) defaults to none',
  (select media_alt = '{}' from public.transmissions where id = '4c100000-0000-4000-8000-000000000003'));

-- ═══ 6. thread notifications for the root author ════════════════════════
select pg_temp.as_owner();
delete from public.notifications where user_id::text like '4c000000-0000-4000-8000-00000000000%';
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.create_transmission('4c500000-0000-4000-8000-000000000001', 'cs root by ann');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select public.create_transmission('4c500000-0000-4000-8000-000000000002', 'cs ben replies to ann', _parent_id => '4c500000-0000-4000-8000-000000000001');
select pg_temp.as_owner();
select pg_temp.check('thread: a direct reply notifies the root author exactly once (no thread duplicate)',
  (select count(*) = 1 and bool_and(type = 'comment' and payload -> 'thread' is null) from public.notifications
    where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000002'));
select pg_temp.as_user('4c000000-0000-4000-8000-000000000003');
select public.create_transmission('4c500000-0000-4000-8000-000000000003', 'cs cy replies to ben', _parent_id => '4c500000-0000-4000-8000-000000000002');
select public.create_transmission('4c500000-0000-4000-8000-000000000004', 'cs cy replies to ben again', _parent_id => '4c500000-0000-4000-8000-000000000002');
select public.create_transmission('4c500000-0000-4000-8000-000000000005', 'cs cy replies to self deeper', _parent_id => '4c500000-0000-4000-8000-000000000004');
select pg_temp.as_owner();
select pg_temp.check('thread: the direct parent still gets a "reply" for each reply',
  (select count(*) = 2 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000002' and actor_id = '4c000000-0000-4000-8000-000000000003' and type = 'reply'));
select pg_temp.check('thread: the root author gets one notification per replier for deeper replies (deduped)',
  (select count(*) = 1 and bool_and(type = 'comment' and (payload ->> 'thread')::boolean and payload ->> 'root_id' = '4c500000-0000-4000-8000-000000000001'
                                    and dedupe_key = 'thread:4c500000-0000-4000-8000-000000000001:4c000000-0000-4000-8000-000000000003')
     from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000003'),
  (select string_agg(type || ':' || coalesce(dedupe_key, '-'), ' ') from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001'));
-- another replier → their own (single) notification; the root author replying deeper notifies nobody about "their thread"
select pg_temp.as_user('4c000000-0000-4000-8000-000000000004');
select public.create_transmission('4c500000-0000-4000-8000-000000000006', 'cs dee replies to cy', _parent_id => '4c500000-0000-4000-8000-000000000003');
select public.create_transmission('4c500000-0000-4000-8000-000000000007', 'cs dee mentions root @cs_ann', _parent_id => '4c500000-0000-4000-8000-000000000003');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.create_transmission('4c500000-0000-4000-8000-000000000008', 'cs ann replies deep in own thread', _parent_id => '4c500000-0000-4000-8000-000000000003');
select pg_temp.as_owner();
select pg_temp.check('thread: a second replier produces one more thread notification',
  (select count(*) = 1 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000004' and (payload ->> 'thread')::boolean));
select pg_temp.check('thread: a deep reply that @mentions the root author sends the mention only',
  (select count(*) = 1 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000004' and type = 'mention')
  and (select count(*) = 2 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000004'));
select pg_temp.check('thread: the root author is never notified about their own reply',
  not exists (select 1 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000001'));
-- preferences, mutes and blocks are respected (fay: replies off · ann mutes dee, already blocks eve)
insert into public.notification_preferences (user_id, replies) values ('4c000000-0000-4000-8000-000000000006', false)
  on conflict (user_id) do update set replies = false;
insert into public.mutes (muter_id, target_type, target) values ('4c000000-0000-4000-8000-000000000001', 'being', '4c000000-0000-4000-8000-000000000004');
delete from public.notifications where user_id::text like '4c000000-0000-4000-8000-00000000000%';
select pg_temp.as_user('4c000000-0000-4000-8000-000000000006');
select public.create_transmission('4c500000-0000-4000-8000-000000000010', 'cs root by fay');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select public.create_transmission('4c500000-0000-4000-8000-000000000011', 'cs ben replies to fay', _parent_id => '4c500000-0000-4000-8000-000000000010');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000003');
select public.create_transmission('4c500000-0000-4000-8000-000000000012', 'cs cy replies to ben under fay', _parent_id => '4c500000-0000-4000-8000-000000000011');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000004');
select public.create_transmission('4c500000-0000-4000-8000-000000000013', 'cs dee (muted by ann) replies deep', _parent_id => '4c500000-0000-4000-8000-000000000005');
select pg_temp.as_owner();
select pg_temp.check('thread: the "replies" preference turns it off',
  not exists (select 1 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000006'));
select pg_temp.check('thread: a muted replier does not notify the root author',
  not exists (select 1 from public.notifications where user_id = '4c000000-0000-4000-8000-000000000001' and actor_id = '4c000000-0000-4000-8000-000000000004'));
select pg_temp.as_user('4c000000-0000-4000-8000-000000000005');
select pg_temp.must_fail('thread: a blocked being cannot reply into the thread at all',
  $$select public.create_transmission('4c500000-0000-4000-8000-000000000014', 'cs eve replies', _parent_id => '4c500000-0000-4000-8000-000000000003')$$, '.');

-- ═══ 7. replies to a burst expire with it; archive ═══════════════════════
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select public.create_transmission('4c600000-0000-4000-8000-000000000009', 'cs second burst', _is_burst => true);
select pg_temp.as_user('4c000000-0000-4000-8000-000000000002');
select public.record_story_view('4c600000-0000-4000-8000-000000000009');
select public.create_transmission('4c600000-0000-4000-8000-000000000001', 'cs ben replies to the burst', _parent_id => '4c600000-0000-4000-8000-000000000009');
select pg_temp.as_owner();
select pg_temp.check('burst reply: inherits the burst''s expiry and is not a burst itself',
  (select r.expires_at = b.expires_at and not r.is_burst from public.transmissions r, public.transmissions b
    where r.id = '4c600000-0000-4000-8000-000000000001' and b.id = '4c600000-0000-4000-8000-000000000009'));
update public.transmissions set expires_at = now() - interval '1 minute'
 where id in ('4c600000-0000-4000-8000-000000000009', '4c600000-0000-4000-8000-000000000001');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000003');
select pg_temp.keep('cy_expired', coalesce(public.get_thread('4c600000-0000-4000-8000-000000000009') -> 'post', 'null'::jsonb));
select pg_temp.keep('cy_expired_reply', coalesce(public.get_thread('4c600000-0000-4000-8000-000000000001') -> 'post', 'null'::jsonb));
select pg_temp.keep('cy_expired_view', public.record_story_view('4c600000-0000-4000-8000-000000000009'));
select pg_temp.keep('cy_expired_rail', (select coalesce(jsonb_agg(x -> 'id'), '[]') from jsonb_array_elements(public.get_bursts()) x where x ->> 'id' = '4c600000-0000-4000-8000-000000000009'));
select pg_temp.must_fail('expired burst: nobody else can reply to it',
  $$select public.create_transmission('4c600000-0000-4000-8000-000000000002', 'cs late reply', _parent_id => '4c600000-0000-4000-8000-000000000009')$$, 'not found');
select pg_temp.must_fail('expired burst: the archive is the author''s only',
  $$select public.get_story_viewers('4c600000-0000-4000-8000-000000000009')$$, 'only the author');
select pg_temp.as_user('4c000000-0000-4000-8000-000000000001');
select pg_temp.keep('ann_expired', public.get_thread('4c600000-0000-4000-8000-000000000009') -> 'post');
select pg_temp.keep('ann_archive', public.get_my_bursts());
select pg_temp.keep('ann_expired_viewers', public.get_story_viewers('4c600000-0000-4000-8000-000000000009'));
select pg_temp.keep('ann_expired_rail', (select coalesce(jsonb_agg(x -> 'id'), '[]') from jsonb_array_elements(public.get_bursts()) x where x ->> 'id' = '4c600000-0000-4000-8000-000000000009'));
select pg_temp.as_owner();
select pg_temp.check('expired burst: gone for others (thread, its replies, rail) and no late views',
  (select (select v from t_out where k = 'cy_expired') = 'null'::jsonb and (select v from t_out where k = 'cy_expired_reply') = 'null'::jsonb
      and (select v ->> 'recorded' from t_out where k = 'cy_expired_view') = 'false' and (select v from t_out where k = 'cy_expired_rail') = '[]'::jsonb),
  (select string_agg(k || '=' || left(v::text, 60), ' ') from t_out where k like 'cy_expired%'));
select pg_temp.check('expired burst: the author keeps it (direct link + archive + viewer list), but not in the rail',
  (select (select v ->> 'id' from t_out where k = 'ann_expired') = '4c600000-0000-4000-8000-000000000009'
      and exists (select 1 from jsonb_array_elements((select v -> 'items' from t_out where k = 'ann_archive')) x where x ->> 'id' = '4c600000-0000-4000-8000-000000000009')
      and (select (v ->> 'count')::int >= 1 from t_out where k = 'ann_expired_viewers')
      and (select v from t_out where k = 'ann_expired_rail') = '[]'::jsonb));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'content & stories tests failed'; end if; end $$;
rollback;
