-- Groups, channels, delete for everyone, disappearing messages, requests and push (migration 20261230200000_chat_plus.sql).
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/chat_plus.test.sql
begin;
set client_min_messages = warning;
\o /dev/null

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;
create temp table t_out (k text primary key, v jsonb);
grant all on t_out to anon, authenticated;

create function pg_temp.as_user(_uid uuid, _aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', _aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function pg_temp.as_owner_with(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', case when _uid is null then '{}' else json_build_object('sub', _uid, 'role', 'authenticated')::text end, true);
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
create function pg_temp.u(_n int) returns uuid language sql immutable as $$ select ('70000000-0000-4000-8000-00000000000' || _n)::uuid $$;
create function pg_temp.g() returns uuid language sql stable as $$ select (v ->> 'id')::uuid from t_out where k = 'group' $$;
create function pg_temp.ch() returns uuid language sql stable as $$ select (v ->> 'id')::uuid from t_out where k = 'channel' $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- fixtures: 1 ana (owner), 2 bo (follows ana), 3 cy, 4 dee (blocked ana), 5 eve (takes no messages), 6 out (stranger)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated', 'cp_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'cp_' || h)::jsonb, now(), now()
  from (values (1,'ana'), (2,'bo'), (3,'cy'), (4,'dee'), (5,'eve'), (6,'out')) v(n, h);
update public.profiles set onboarding_complete = true where id = any (array(select pg_temp.u(n) from generate_series(1, 6) n));
insert into public.follows (follower_id, following_id) values (pg_temp.u(2), pg_temp.u(1));
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u(4), pg_temp.u(1));
insert into public.privacy_settings (user_id, who_can_dm) values (pg_temp.u(5), 'nobody') on conflict (user_id) do update set who_can_dm = 'nobody';

-- ── the welcome ─────────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.check('a new being already follows the official channel, with an unread welcome',
  (select c ->> 'slug' = 'alienbook' and (c ->> 'official')::boolean and (c ->> 'unread')::int = 1 and c ->> 'welcome' like '%{name}%' and not (c ->> 'can_post')::boolean from jsonb_array_elements(public.my_channels()) c));
select pg_temp.check('the unread badge counts it', (public.get_unread_counts() ->> 'messages')::int = 1);
select public.channel_seen((select (c ->> 'id')::uuid from jsonb_array_elements(public.my_channels()) c));
select pg_temp.check('and forgets it once read', (public.get_unread_counts() ->> 'messages')::int = 0);
select pg_temp.must_fail('nobody but staff posts in the official channel', $$select public.post_to_channel((select (c ->> 'id')::uuid from jsonb_array_elements(public.my_channels()) c), 'hi')$$, 'only the channel');
select pg_temp.must_fail('a name that looks like ours is refused', $$select public.create_channel('A1ienbook News', 'news_x')$$, 'belongs to Alienbook');
select pg_temp.must_fail('tables behind the channels are closed', $$select * from public.broadcast_followers$$, 'permission denied');
select pg_temp.must_fail('push addresses are closed', $$select * from public.push_subscriptions$$, 'permission denied');
select pg_temp.must_fail('push targets are for the server only', $$select public.push_targets(pg_temp.u(1), pg_temp.u(2))$$, 'permission denied');
select pg_temp.must_fail('the push private key is for the server only', $$select public.push_keys_get()$$, 'permission denied');
select pg_temp.must_fail('a push address must belong to a browser maker', $$select public.save_push('https://evil.example/x')$$, 'not supported');

-- ── groups ──────────────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(1));
insert into t_out select 'group', public.create_group('  Night crew ', array[pg_temp.u(2), pg_temp.u(3), pg_temp.u(4), pg_temp.u(5)]);
select pg_temp.check('people who blocked me or take no messages are left out, and named', (select v -> 'skipped' @> '["cp_dee","cp_eve"]' and jsonb_array_length(v -> 'skipped') = 2 from t_out where k = 'group'));
select pg_temp.as_owner_with(null);
select pg_temp.check('a follower is in at once, anyone else is invited',
  (select string_agg(right(user_id::text, 1) || request_state, ',' order by user_id) = '1accepted,2accepted,3pending' from public.conversation_members where conversation_id = pg_temp.g()));
update public.conversation_members set joined_at = now() - interval '1 minute' where conversation_id = pg_temp.g();
select pg_temp.as_user(pg_temp.u(1));
insert into public.messages (id, conversation_id, sender_id, ciphertext, nonce) values ('72000000-0000-4000-8000-000000000001', pg_temp.g(), pg_temp.u(1), 'ab1:{"v":1}', 'AAAAAAAAAAAAAAAA');
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.check('a stranger sees no group message', not exists (select 1 from public.messages where conversation_id = pg_temp.g()));
select pg_temp.check('a stranger sees no group lines', public.conversation_log(pg_temp.g()) = '[]'::jsonb);
select pg_temp.must_fail('a stranger cannot add themselves', $$select public.add_group_members(pg_temp.g(), array[pg_temp.u(6)])$$, 'only an admin');
select pg_temp.must_fail('a stranger cannot join through the table', $$insert into public.conversation_members (conversation_id, user_id) values (pg_temp.g(), pg_temp.u(6))$$);
select pg_temp.as_user(pg_temp.u(2));
select pg_temp.must_fail('a member cannot add people', $$select public.add_group_members(pg_temp.g(), array[pg_temp.u(6)])$$, 'only an admin');
select pg_temp.must_fail('a member cannot remove people', $$select public.remove_group_member(pg_temp.g(), pg_temp.u(3))$$, 'only an admin');
select pg_temp.must_fail('a member cannot rename', $$select public.rename_group(pg_temp.g(), 'mine')$$, 'only an admin');
select pg_temp.must_fail('a member cannot rename through the table', $$update public.conversations set title = 'mine' where id = pg_temp.g()$$, 'permission denied');
select pg_temp.must_fail('a member cannot make themselves admin', $$update public.conversation_members set role = 'admin' where user_id = pg_temp.u(2)$$, 'permission denied');
select pg_temp.must_fail('a member cannot set the timer', $$select public.set_message_timer(pg_temp.g(), 86400)$$, 'only an admin');
select pg_temp.must_fail('a member cannot delete someone else''s message', $$select public.delete_message('72000000-0000-4000-8000-000000000001')$$, 'your own');
-- someone who joins later
select pg_temp.as_user(pg_temp.u(1));
select public.add_group_members(pg_temp.g(), array[pg_temp.u(6)]);
select pg_temp.as_owner_with(null);
update public.conversation_members set joined_at = now() + interval '1 second' where conversation_id = pg_temp.g() and user_id = pg_temp.u(6);
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.check('a new member does not see what was said before', not exists (select 1 from public.messages where conversation_id = pg_temp.g()));
select public.respond_message_request(pg_temp.g(), false);
select pg_temp.as_owner_with(null);
select pg_temp.check('declining an invitation takes the being out', not exists (select 1 from public.conversation_members where conversation_id = pg_temp.g() and user_id = pg_temp.u(6)));
-- delete for everyone, timer
select pg_temp.as_user(pg_temp.u(1));
select public.delete_message('72000000-0000-4000-8000-000000000001');
select pg_temp.check('deleting wipes the ciphertext and leaves a mark', (select ciphertext is null and nonce is null and deleted_at is not null from public.messages where id = '72000000-0000-4000-8000-000000000001'));
select pg_temp.must_fail('odd timers are refused', $$select public.set_message_timer(pg_temp.g(), 5)$$, 'choose');
select public.set_message_timer(pg_temp.g(), 86400);
select pg_temp.must_fail('a client cannot choose an expiry', $$insert into public.messages (conversation_id, sender_id, ciphertext, nonce, expires_at) values (pg_temp.g(), pg_temp.u(1), 'ab1:{}', 'A', now())$$, 'permission denied');
insert into public.messages (id, conversation_id, sender_id, ciphertext, nonce) values ('72000000-0000-4000-8000-000000000002', pg_temp.g(), pg_temp.u(1), 'ab1:{"v":1}', 'AAAAAAAAAAAAAAAA');
select pg_temp.check('the timer stamps new messages', (select expires_at > now() + interval '23 hours' from public.messages where id = '72000000-0000-4000-8000-000000000002'));
select pg_temp.as_owner_with(null);
update public.messages set expires_at = now() - interval '1 second' where id = '72000000-0000-4000-8000-000000000002';
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('an expired message is not served, not even to its sender', not exists (select 1 from public.messages where id = '72000000-0000-4000-8000-000000000002'));
select pg_temp.as_owner_with(null);
select private.purge_expired_messages();
select pg_temp.check('and is then deleted for good', not exists (select 1 from public.messages where id = '72000000-0000-4000-8000-000000000002'));
-- roles and leaving
select pg_temp.as_user(pg_temp.u(1));
select public.remove_group_member(pg_temp.g(), pg_temp.u(1));
select pg_temp.as_owner_with(null);
select pg_temp.check('when the owner leaves, a member takes over', (select created_by = pg_temp.u(2) from public.conversations where id = pg_temp.g()));

-- ── requests ────────────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.check('facts about someone are only for people they share a chat with', public.chat_trust(pg_temp.u(3)) is null);
insert into t_out select 'dm', to_jsonb(public.start_conversation(pg_temp.u(3)));
select pg_temp.as_user(pg_temp.u(3));
select pg_temp.check('a request shows who is writing', (public.chat_trust(pg_temp.u(6)) ->> 'mutuals')::int = 0);
select pg_temp.as_owner_with(null);
insert into private.rate_events (user_id, kind) select pg_temp.u(6), 'dm_requests' from generate_series(1, 40);
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.must_fail('chats with strangers have a daily limit', $$select public.start_conversation(pg_temp.u(2))$$, 'rate');
select pg_temp.check('chats that already exist still open', public.start_conversation(pg_temp.u(3)) = (select (v #>> '{}')::uuid from t_out where k = 'dm'));

-- ── channels ────────────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(3));
insert into t_out select 'channel', public.create_channel('Desert lights', 'desert_lights', 'What we see');
select pg_temp.must_fail('a link is used once', $$select public.create_channel('Other', 'desert_lights')$$, 'taken');
select pg_temp.must_fail('pictures from elsewhere are refused', $$select public.post_to_channel(pg_temp.ch(), 'x', 'https://evil.example/a.png')$$, 'invalid picture');
select pg_temp.as_user(pg_temp.u(6));
select public.follow_channel(pg_temp.ch(), true);
select pg_temp.as_owner_with(null);
update public.broadcast_followers set joined_at = now() - interval '1 minute' where user_id = pg_temp.u(6); -- one transaction, one now()
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.must_fail('a follower cannot post', $$select public.post_to_channel(pg_temp.ch(), 'x')$$, 'only the channel');
select pg_temp.must_fail('a follower cannot close it', $$select public.close_channel(pg_temp.ch())$$, 'not found');
select pg_temp.as_user(pg_temp.u(3));
insert into t_out select 'post', public.post_to_channel(pg_temp.ch(), 'First light');
select pg_temp.as_user(pg_temp.u(6));
select pg_temp.check('a post is unread for followers', (public.get_channel('desert_lights') ->> 'unread')::int = 1 and jsonb_array_length(public.channel_posts(pg_temp.ch())) = 1);
select pg_temp.must_fail('a follower cannot delete a post', $$select public.delete_channel_post((select (v ->> 'id')::uuid from t_out where k = 'post'))$$, 'not found');
insert into public.reports (reporter_id, target_type, target_id, reason) values (pg_temp.u(6), 'broadcast', pg_temp.ch()::text, 'spam');
select pg_temp.must_fail('a report needs a real channel', $$insert into public.reports (reporter_id, target_type, target_id, reason) values (pg_temp.u(6), 'broadcast', gen_random_uuid()::text, 'spam')$$, 'not found');
select pg_temp.as_anon();
select pg_temp.must_fail('guests cannot list chat channels', $$select public.my_channels()$$, 'permission denied');
select pg_temp.must_fail('guests cannot open groups', $$select public.create_group('x', '{}')$$, 'permission denied');

-- ── account deletion ────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(2));
insert into t_out select 'mine', public.create_group('Theirs too', array[pg_temp.u(3)]);
select pg_temp.as_owner_with(null);
update public.conversation_members set request_state = 'accepted' where conversation_id = (select (v ->> 'id')::uuid from t_out where k = 'mine');
delete from auth.users where id = pg_temp.u(2);
select pg_temp.check('a deleted owner''s group goes on with someone else', (select created_by = pg_temp.u(3) from public.conversations where id = (select (v ->> 'id')::uuid from t_out where k = 'mine')));
delete from auth.users where id = any (array[pg_temp.u(1), pg_temp.u(3), pg_temp.u(6)]);
select pg_temp.check('several accounts can go in one statement', not exists (select 1 from public.conversations where id = (select (v ->> 'id')::uuid from t_out where k = 'mine')) and not exists (select 1 from public.broadcast_channels where slug = 'desert_lights'));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner_with(null);
\o
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'chat tests failed'; end if; end $$;
rollback;
