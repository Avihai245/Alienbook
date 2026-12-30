-- Social core (20261229180000): threads, reply control, hidden replies, quotes, history, community feed, lists,
-- post alerts, followers you know, search operators.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/social_core.test.sql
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

create function pg_temp.u(n integer) returns uuid language sql immutable as $$ select ('5c000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.p(n integer) returns uuid language sql immutable as $$ select ('5c100000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- 1 ann (author) · 2 ben (ann follows him, he follows ann) · 3 cy (follows ann) · 4 dee (stranger) · 5 eve (blocked) · 6 pro (protected)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated', 'sc_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'sc_' || h)::jsonb, now(), now()
  from (values (1,'ann'), (2,'ben'), (3,'cy'), (4,'dee'), (5,'eve'), (6,'pro')) v(n, h);
update public.profiles set onboarding_complete = true where id::text like '5c000000%';
update public.profiles set is_protected = true where id = pg_temp.u(6);
insert into public.privacy_settings (user_id, protected_account) values (pg_temp.u(6), true) on conflict (user_id) do update set protected_account = true;
insert into public.follows (follower_id, following_id) values (pg_temp.u(1), pg_temp.u(2)), (pg_temp.u(2), pg_temp.u(1)), (pg_temp.u(3), pg_temp.u(1)), (pg_temp.u(3), pg_temp.u(2));

-- ═══ 1. threads ═════════════════════════════════════════════════════════
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.keep('t', public.publish_posts(jsonb_build_array(
  jsonb_build_object('id', pg_temp.p(1), 'content', 'sc one @sc_dee'), jsonb_build_object('id', pg_temp.p(2), 'content', 'sc two'), jsonb_build_object('id', pg_temp.p(3), 'content', 'sc three'))));
select pg_temp.check('thread: three posts in one chain', (select count(*) = 3 and bool_and(thread_id = pg_temp.p(1)) and max(thread_pos) = 3 from public.transmissions where thread_id = pg_temp.p(1)));
select pg_temp.check('thread: retry does not publish twice', (public.publish_posts(jsonb_build_array(
  jsonb_build_object('id', pg_temp.p(1), 'content', 'sc one @sc_dee'), jsonb_build_object('id', pg_temp.p(2), 'content', 'sc two'), jsonb_build_object('id', pg_temp.p(3), 'content', 'sc three'))) ->> 'id')::uuid = pg_temp.p(1)
  and (select count(*) = 3 from public.transmissions where thread_id = pg_temp.p(1)));
select pg_temp.check('thread: head card knows its size', (public.get_thread(pg_temp.p(1)) #>> '{post,thread,count}')::int = 3);
select pg_temp.check('thread: context returns the rest in order', (select jsonb_agg(x ->> 'content') = '["sc two","sc three"]' from jsonb_array_elements(public.get_post_context(pg_temp.p(1)) -> 'thread') x));
select pg_temp.check('thread: continuation is not listed as a reply', jsonb_array_length(public.get_post_replies(pg_temp.p(1)) -> 'items') = 0);
select pg_temp.must_fail('thread: one bad post cancels all', format('select public.publish_posts(%L)', jsonb_build_array(jsonb_build_object('id', pg_temp.p(8), 'content', 'ok'), jsonb_build_object('id', pg_temp.p(9), 'content', ' '))), 'needs text');
select pg_temp.check('thread: nothing left after a failure', not exists (select 1 from public.transmissions where id = pg_temp.p(8)));
select pg_temp.must_fail('thread: 26 posts refused', $$select public.publish_posts((select jsonb_agg(jsonb_build_object('content', 'x')) from generate_series(1, 26)))$$, 'up to 25');
select pg_temp.must_fail('thread columns are not writable', format('update public.transmissions set thread_id = null where id = %L', pg_temp.p(1)), 'permission denied');
select pg_temp.must_fail('reply_scope is not writable directly', format('update public.transmissions set reply_scope = ''nobody'' where id = %L', pg_temp.p(1)), 'permission denied');
select pg_temp.as_user(pg_temp.u(4));
select pg_temp.must_fail('finish_publish refuses someone else''s post', format('select private.finish_publish(array[%L]::uuid[], ''nobody'', null)', pg_temp.p(1)), 'one thread|permission|schema');
select pg_temp.as_anon();
select pg_temp.must_fail('guests cannot publish', $$select public.publish_posts('[{"content":"x"}]')$$, 'permission denied');
select pg_temp.check('guests read a thread', jsonb_array_length(public.get_post_context(pg_temp.p(1)) -> 'thread') = 2);

-- ═══ 2. who can reply ═══════════════════════════════════════════════════
select pg_temp.as_user(pg_temp.u(1));
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(10), 'content', 'sc following @sc_dee')), '{"reply_scope":"following"}');
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(11), 'content', 'sc mentioned @sc_dee')), '{"reply_scope":"mentioned"}');
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(12), 'content', 'sc nobody @sc_dee')), '{"reply_scope":"nobody"}');
select public.create_transmission(pg_temp.p(13), 'author reply', _parent_id => pg_temp.p(12));
select pg_temp.check('author can always reply', exists (select 1 from public.transmissions where id = pg_temp.p(13)));
select pg_temp.as_user(pg_temp.u(2));
select public.create_transmission(pg_temp.p(14), 'ben ok', _parent_id => pg_temp.p(10));
select pg_temp.check('following: followed person replies', exists (select 1 from public.transmissions where id = pg_temp.p(14)));
select pg_temp.must_fail('mentioned: others refused', format('select public.create_transmission(null, ''x'', _parent_id => %L)', pg_temp.p(11)), 'only people mentioned');
select pg_temp.must_fail('nobody: refused', format('select public.create_transmission(null, ''x'', _parent_id => %L)', pg_temp.p(12)), 'turned off');
select pg_temp.must_fail('nobody: deeper replies refused too', format('select public.create_transmission(null, ''x'', _parent_id => %L)', pg_temp.p(13)), 'turned off');
select pg_temp.must_fail('nobody: direct insert refused too', format('insert into public.transmissions (author_id, content, parent_id) values (%L, ''x'', %L)', pg_temp.u(2), pg_temp.p(12)), 'turned off');
select pg_temp.must_fail('only the author changes the setting', format('select public.set_reply_scope(%L, ''everyone'')', pg_temp.p(12)), 'only the author');
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.must_fail('following: a mere follower refused', format('select public.create_transmission(null, ''x'', _parent_id => %L)', pg_temp.p(10)), 'follows or mentions');
select pg_temp.check('context: can_reply false', (public.get_post_context(pg_temp.p(10)) ->> 'can_reply')::boolean = false);
select pg_temp.as_user(pg_temp.u(4));
select public.create_transmission(pg_temp.p(15), 'dee ok', _parent_id => pg_temp.p(10));
select public.create_transmission(pg_temp.p(16), 'dee ok', _parent_id => pg_temp.p(11));
select pg_temp.check('mentioned person replies to both', (select count(*) = 2 from public.transmissions where id in (pg_temp.p(15), pg_temp.p(16))));
select pg_temp.as_user(pg_temp.u(1));
select public.set_reply_scope(pg_temp.p(12), 'everyone');
select pg_temp.as_user(pg_temp.u(3));
select public.create_transmission(pg_temp.p(17), 'cy now ok', _parent_id => pg_temp.p(12));
select pg_temp.check('reopened post accepts replies', exists (select 1 from public.transmissions where id = pg_temp.p(17)));

-- ═══ 3. reply order, hidden replies, quotes, history ════════════════════
select pg_temp.as_owner();
insert into public.transmissions (id, author_id, content, created_at) values (pg_temp.p(20), pg_temp.u(1), 'sc sorted', now() - interval '3 hours');
insert into public.transmissions (id, author_id, content, parent_id, created_at) values
  (pg_temp.p(21), pg_temp.u(2), 'old', pg_temp.p(20), now() - interval '2 hours'), (pg_temp.p(22), pg_temp.u(3), 'liked', pg_temp.p(20), now() - interval '90 minutes'), (pg_temp.p(23), pg_temp.u(4), 'new', pg_temp.p(20), now() - interval '1 hour');
update public.transmissions set resonate_count = 5 where id = pg_temp.p(22);
create function pg_temp.order_of(_sort text, _hidden boolean default false) returns text language sql as $$
  select string_agg(x ->> 'content', ',') from jsonb_array_elements(public.get_post_replies(pg_temp.p(20), _sort, _hidden => _hidden) -> 'items') x $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
select pg_temp.as_anon();
select pg_temp.check('replies: old', pg_temp.order_of('old') = 'old,liked,new', pg_temp.order_of('old'));
select pg_temp.check('replies: new', pg_temp.order_of('new') = 'new,liked,old', pg_temp.order_of('new'));
select pg_temp.check('replies: top', pg_temp.order_of('top') = 'liked,old,new', pg_temp.order_of('top'));
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.must_fail('only the author hides replies', format('select public.hide_reply(%L, true)', pg_temp.p(23)), 'only the author');
select pg_temp.must_fail('hidden marks are not writable', format('insert into public.hidden_replies (transmission_id, hidden_by) values (%L, %L)', pg_temp.p(23), pg_temp.u(2)), 'permission denied');
select pg_temp.as_user(pg_temp.u(1));
select public.hide_reply(pg_temp.p(23), true);
select pg_temp.as_anon();
select pg_temp.check('hidden reply leaves the list', pg_temp.order_of('old') = 'old,liked');
select pg_temp.check('hidden reply can still be opened', pg_temp.order_of('old', true) = 'new' and (public.get_post_context(pg_temp.p(20)) ->> 'hidden_replies')::int = 1);
select pg_temp.as_user(pg_temp.u(1));
select public.hide_reply(pg_temp.p(23), false);
select pg_temp.check('unhide', pg_temp.order_of('old') = 'old,liked,new');
select pg_temp.as_user(pg_temp.u(2));
select public.create_transmission(pg_temp.p(24), 'sc quote', _quote_of => pg_temp.p(1));
select public.create_transmission(pg_temp.p(25), 'sc private quote', _visibility => 'followers', _quote_of => pg_temp.p(1));
select pg_temp.as_anon();
select pg_temp.check('quotes: only visible ones are listed and counted', jsonb_array_length(public.get_quotes(pg_temp.p(1)) -> 'items') = 1 and (public.get_post_context(pg_temp.p(1)) ->> 'quotes')::int = 1);
select pg_temp.as_user(pg_temp.u(1));
update public.transmissions set content = 'sc one edited' where id = pg_temp.p(1);
select pg_temp.as_anon();
select pg_temp.check('history: earlier version is public', public.get_post_revisions(pg_temp.p(1)) #>> '{0,content}' = 'sc one @sc_dee');
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('history table itself stays closed', not exists (select 1 from public.transmission_revisions));
update public.transmissions set content = 'sc private quote 2' where id = pg_temp.p(25);
select pg_temp.as_user(pg_temp.u(4));
select pg_temp.check('history: not for a post you cannot see', public.get_post_revisions(pg_temp.p(25)) = '[]'::jsonb);

-- ═══ 4. communities ═════════════════════════════════════════════════════
select pg_temp.as_owner();
insert into public.communities (id, slug, name, owner_id, visibility) values (pg_temp.p(90), 'sc-room', 'SC room', pg_temp.u(1), 'public'), (pg_temp.p(91), 'sc-closed', 'SC closed', pg_temp.u(1), 'private');
insert into public.community_flair (id, community_id, label, color) values (pg_temp.p(92), pg_temp.p(90), 'Sighting', '#d3f82b'), (pg_temp.p(93), pg_temp.p(91), 'Other', '#d3f82b');
select pg_temp.as_user(pg_temp.u(1));
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(30), 'content', 'room flair')), jsonb_build_object('community_id', pg_temp.p(90), 'flair_id', pg_temp.p(92)));
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(31), 'content', 'room wrong flair')), jsonb_build_object('community_id', pg_temp.p(90), 'flair_id', pg_temp.p(93)));
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(32), 'content', 'closed room')), jsonb_build_object('community_id', pg_temp.p(91)));
select pg_temp.as_owner();
update public.transmissions set resonate_count = 50, created_at = now() - interval '20 days' where id = pg_temp.p(31);
select pg_temp.as_anon();
select pg_temp.check('flair shows on the post', public.get_thread(pg_temp.p(30)) #>> '{post,flair,label}' = 'Sighting');
select pg_temp.check('flair of another community is dropped', public.get_thread(pg_temp.p(31)) #> '{post,flair}' is null);
select pg_temp.check('community: flair filter', jsonb_array_length(public.get_community_feed(pg_temp.p(90), 'new', _flair => pg_temp.p(92)) -> 'items') = 1);
select pg_temp.check('community: top of the week leaves old posts out', jsonb_array_length(public.get_community_feed(pg_temp.p(90), 'top', 'week') -> 'items') = 1);
select pg_temp.check('community: top of all time', public.get_community_feed(pg_temp.p(90), 'top', 'all') #>> '{items,0,id}' = pg_temp.p(31)::text);
select pg_temp.check('community: private room stays closed', jsonb_array_length(public.get_community_feed(pg_temp.p(91), 'new') -> 'items') = 0);

-- ═══ 5. lists ═══════════════════════════════════════════════════════════
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.keep('l', public.save_list(null, 'Friends', 'x', true));
select public.set_list_member((select (v ->> 'id')::uuid from t_out where k = 'l'), pg_temp.u(2), true);
select public.set_list_member((select (v ->> 'id')::uuid from t_out where k = 'l'), pg_temp.u(5), true);
select public.set_list_member((select (v ->> 'id')::uuid from t_out where k = 'l'), pg_temp.u(6), true);
select pg_temp.check('list: shows membership', public.my_lists(pg_temp.u(2)) #>> '{0,has_member}' = 'true' and public.my_lists() #>> '{0,member_count}' = '3');
select pg_temp.as_owner();
insert into public.transmissions (id, author_id, content) values (pg_temp.p(40), pg_temp.u(6), 'sc protected post'), (pg_temp.p(41), pg_temp.u(5), 'sc eve post');
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('list feed: members only, protected posts stay hidden', (select bool_and(x #>> '{author,handle}' in ('sc_ben', 'sc_eve')) and count(*) >= 2
  from jsonb_array_elements(public.get_list_feed((select (v ->> 'id')::uuid from t_out where k = 'l')) -> 'items') x));
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(1), pg_temp.u(5));
select pg_temp.check('list: blocking removes the member', public.my_lists() #>> '{0,member_count}' = '2');
select pg_temp.must_fail('list: cannot add a blocked account', format('select public.set_list_member(%L, %L, true)', (select v ->> 'id' from t_out where k = 'l'), pg_temp.u(5)), 'cannot add');
select pg_temp.must_fail('list: name required', $$select public.save_list(null, '  ')$$, '1 to 50');
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.check('list: invisible to others', public.get_list((select (v ->> 'id')::uuid from t_out where k = 'l')) is null
  and jsonb_array_length(public.get_list_feed((select (v ->> 'id')::uuid from t_out where k = 'l')) -> 'items') = 0 and not exists (select 1 from public.list_members));
select pg_temp.must_fail('list: others cannot edit', format('select public.set_list_member(%L, %L, true)', (select v ->> 'id' from t_out where k = 'l'), pg_temp.u(2)), 'not found');
select pg_temp.must_fail('list: others cannot delete', format('select public.delete_list(%L)', (select v ->> 'id' from t_out where k = 'l')), 'not found');
select pg_temp.must_fail('list: no direct writes', format('insert into public.lists (owner_id, name) values (%L, ''x'')', pg_temp.u(2)), 'permission denied');

-- ═══ 6. alerts, followers you know ══════════════════════════════════════
select pg_temp.must_fail('alerts need a follow', format('select public.set_post_alerts(%L, true)', pg_temp.u(6)), 'follow this account');
select public.set_post_alerts(pg_temp.u(1), true);
select pg_temp.as_user(pg_temp.u(1));
select public.create_transmission(pg_temp.p(50), 'sc alert me');
select public.create_transmission(pg_temp.p(51), 'sc alert me @sc_ben');
select public.create_transmission(pg_temp.p(52), 'a reply', _parent_id => pg_temp.p(50));
select pg_temp.as_owner();
select pg_temp.check('alert: one for the post, none for a reply or a mention', (select count(*) = 1 and bool_and(entity_id = pg_temp.p(50)) from public.notifications where user_id = pg_temp.u(2) and type = 'new_post'));
select pg_temp.as_user(pg_temp.u(2));
delete from public.follows where follower_id = pg_temp.u(2) and following_id = pg_temp.u(1);
select pg_temp.check('alerts end with the follow', not exists (select 1 from public.post_alerts));
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.check('followers you know', (public.followers_you_know('sc_ben') ->> 'count')::int = 1 and public.followers_you_know('sc_ben') #>> '{items,0,handle}' = 'sc_ann');
select pg_temp.check('followers you know: protected account says nothing', (public.followers_you_know('sc_pro') ->> 'count')::int = 0);

-- ═══ 7. search ══════════════════════════════════════════════════════════
select pg_temp.as_anon();
select pg_temp.check('search: from + words', (select count(*) = 1 from jsonb_array_elements(public.search_posts('sorted', 'sc_ann') -> 'items')));
select pg_temp.check('search: from only', (select count(*) > 2 and bool_and(x #>> '{author,handle}' = 'sc_ann') from jsonb_array_elements(public.search_posts(null, '@sc_ann') -> 'items') x));
select pg_temp.check('search: min likes', public.search_posts(null, 'sc_cy', _min_likes => 5) #>> '{items,0,content}' = 'liked');
select pg_temp.check('search: until', jsonb_array_length(public.search_posts(null, 'sc_ann', _until => current_date - 2) -> 'items') = 1);
select pg_temp.check('search: protected and private posts stay out', jsonb_array_length(public.search_posts('protected', 'sc_pro') -> 'items') = 0 and jsonb_array_length(public.search_posts(null, 'sc_ben', _sort => 'new') -> 'items') > 0
  and not exists (select 1 from jsonb_array_elements(public.search_posts(null, 'sc_ben') -> 'items') x where x ->> 'content' like 'sc private%'));
select pg_temp.check('search: unknown account finds nothing', jsonb_array_length(public.search_posts('sorted', 'sc_nobody_here') -> 'items') = 0);

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'social core tests failed'; end if; end $$;
rollback;
