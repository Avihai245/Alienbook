-- Regression tests for docs/reports/security-review.md findings fixed in 000820 (phase A).
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/security_fixes.test.sql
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
-- database owner acting with a staff JWT (how SECURITY DEFINER admin RPCs run)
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
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures (as postgres) ──────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('30000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'sf_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'sf_' || h)::jsonb, now(), now()
  from (values (1,'mallory'), (2,'victim1'), (3,'victim2'), (4,'fresh1'), (5,'fresh2'), (6,'fresh3'), (7,'owner'), (8,'staff'), (9,'member')) v(n, h);
update public.profiles set onboarding_complete = true where id::text like '30000000-0000-4000-8000-00000000000%';
insert into public.user_roles (user_id, role) values ('30000000-0000-4000-8000-000000000008', 'moderator');

-- ── C-1: DM integrity ───────────────────────────────────────────────────
-- Phase B (000910) removes direct conversation inserts entirely; phase A (000820) constrains them.
select not has_table_privilege('authenticated', 'public.conversations', 'INSERT') as phase_b \gset
\if :phase_b
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('C-1 (phase B): conversations cannot be created directly',
  $$insert into public.conversations (type, created_by) values ('dm', '30000000-0000-4000-8000-000000000001')$$, 'permission denied');
select pg_temp.must_fail('C-1 (phase B): members cannot be added directly',
  $$insert into public.conversation_members (conversation_id, user_id) select cid, '30000000-0000-4000-8000-000000000001' from (select null::uuid cid) x$$, 'permission denied');
select pg_temp.as_owner_with(null);
-- same fixture rows the phase A path creates, written as the database owner
insert into public.conversations (id, type, created_by) values ('31000000-0000-4000-8000-000000000001', 'dm', '30000000-0000-4000-8000-000000000001');
insert into public.conversation_members (conversation_id, user_id) values ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003');
\else
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
insert into public.conversations (id, type, created_by, dm_key, created_at)
values ('31000000-0000-4000-8000-000000000001', 'dm', '30000000-0000-4000-8000-000000000001',
        '30000000-0000-4000-8000-000000000002:30000000-0000-4000-8000-000000000003', '2000-01-01');
select pg_temp.as_owner_with(null);
select pg_temp.check('C-1: a direct insert cannot claim a pair dm_key or forge created_at',
  (select dm_key is null and created_at > now() - interval '1 minute' from public.conversations where id = '31000000-0000-4000-8000-000000000001'));
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
insert into public.conversation_members (conversation_id, user_id) values ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('C-1: a DM between two other beings cannot be assembled (creator must be one of the two)',
  $$insert into public.conversation_members (conversation_id, user_id) values ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002')$$,
  'includes its creator');
\endif
-- squatted key without members (created before 000820): start_conversation must not return it
select pg_temp.as_owner_with(null);
insert into public.conversations (id, type, created_by, dm_key) values ('31000000-0000-4000-8000-000000000002', 'dm', '30000000-0000-4000-8000-000000000001',
  least('30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004') || ':' || greatest('30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004'));
select pg_temp.as_user('30000000-0000-4000-8000-000000000002');
create temp table t_conv as select public.start_conversation('30000000-0000-4000-8000-000000000004') as cid;
select pg_temp.as_owner_with(null);
select pg_temp.check('C-1: start_conversation detaches a squatted key and returns a conversation of exactly the pair',
  (select cid <> '31000000-0000-4000-8000-000000000002' from t_conv)
  and (select array_agg(user_id order by user_id) from public.conversation_members where conversation_id = (select cid from t_conv))
      = array['30000000-0000-4000-8000-000000000002'::uuid, '30000000-0000-4000-8000-000000000004'::uuid]
  and (select dm_key is null from public.conversations where id = '31000000-0000-4000-8000-000000000002'));
select pg_temp.must_fail('C-1: a third member cannot join a direct conversation (even as the database owner)',
  $$insert into public.conversation_members (conversation_id, user_id) select cid, '30000000-0000-4000-8000-000000000001' from t_conv$$,
  'exactly two members');

-- ── M-9: declined requests and blocks ───────────────────────────────────
update public.conversation_members set request_state = 'declined'
 where conversation_id = '31000000-0000-4000-8000-000000000001' and user_id = '30000000-0000-4000-8000-000000000003';
\if :phase_b
select pg_temp.check('M-9 (phase B): new conversations only come from start_conversation (direct inserts revoked above)', true);
\else
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
insert into public.conversations (id, type, created_by) values ('31000000-0000-4000-8000-000000000003', 'dm', '30000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('M-9: a declined request cannot be re-sent through a new conversation',
  $$insert into public.conversation_members (conversation_id, user_id) values ('31000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003')$$,
  'declined');
\endif
select pg_temp.as_owner_with(null);
insert into public.conversations (id, type, created_by) values ('31000000-0000-4000-8000-000000000004', 'group', '30000000-0000-4000-8000-000000000001');
insert into public.conversation_members (conversation_id, user_id) values
  ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001'), ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000009');
insert into public.blocks (blocker_id, blocked_id) values ('30000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001');
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
-- Since 20261230200000 a block no longer silences a member for the whole group (anyone could mute anyone that way).
-- What it does: no bell for the one who blocked, the client folds the message, and neither can pull the other into a group.
insert into public.messages (conversation_id, sender_id, ciphertext, nonce) values ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'x', 'y');
select pg_temp.as_owner_with(null);
select pg_temp.check('M-9: someone who blocked the sender gets no notification from a shared group',
  not exists (select 1 from public.notifications where user_id = '30000000-0000-4000-8000-000000000009' and dedupe_key = 'message:31000000-0000-4000-8000-000000000004')
  and not exists (select 1 from public.push_targets('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001') t where cardinality(t) > 0));

-- ── H-2: reports ────────────────────────────────────────────────────────
select pg_temp.as_owner_with(null);
insert into public.transmissions (id, author_id, content, visibility) values
  ('32000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'followers-only note', 'followers'),
  ('32000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'public post A', 'public'),
  ('32000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000003', 'public post B', 'public'),
  ('32000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000008', 'staff announcement', 'public');
select pg_temp.as_user('30000000-0000-4000-8000-000000000004');
select pg_temp.must_fail('H-2: a post the reporter cannot see cannot be reported',
  $$select public.report_content('transmission', '32000000-0000-4000-8000-000000000001', 'spam')$$, 'not found');
select pg_temp.must_fail('H-2: garbage targets are rejected', $$select public.report_content('profile', 'not-a-uuid', 'other')$$, 'not found');
do $$ declare u uuid; begin
  foreach u in array array['30000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000006']::uuid[] loop
    perform pg_temp.as_user(u);
    perform public.report_content('transmission', '32000000-0000-4000-8000-000000000002', 'spam');
  end loop;
end $$;
select pg_temp.as_owner_with(null);
select pg_temp.check('H-2: three brand-new accounts do not auto-hide a post',
  (select moderation_state = 'visible' from public.transmissions where id = '32000000-0000-4000-8000-000000000002'));
update public.profiles set created_at = now() - interval '10 days' where id in ('30000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000006');
do $$ declare u uuid; begin
  foreach u in array array['30000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000006']::uuid[] loop
    perform pg_temp.as_user(u);
    perform public.report_content('transmission', '32000000-0000-4000-8000-000000000003', 'spam');
    perform public.report_content('transmission', '32000000-0000-4000-8000-000000000004', 'spam');
  end loop;
end $$;
select pg_temp.as_owner_with(null);
select pg_temp.check('H-2: three established reporters still auto-hide (threshold kept)',
  (select moderation_state = 'hidden' from public.transmissions where id = '32000000-0000-4000-8000-000000000003'));
select pg_temp.check('H-2: staff-authored posts are never auto-hidden',
  (select moderation_state = 'visible' from public.transmissions where id = '32000000-0000-4000-8000-000000000004'));

-- ── M-1: rate limits count attempts ─────────────────────────────────────
insert into public.app_settings (key, value) values ('limits.posts_per_hour', '3'::jsonb)
  on conflict (key) do update set value = excluded.value;
select pg_temp.as_user('30000000-0000-4000-8000-000000000009');
do $$ declare i int; tid uuid; begin
  for i in 1..3 loop
    insert into public.transmissions (author_id, content) values ('30000000-0000-4000-8000-000000000009', 'burst ' || i) returning id into tid;
    delete from public.transmissions where id = tid;
  end loop;
end $$;
select pg_temp.must_fail('M-1: delete-and-repeat no longer resets the posting limit',
  $$insert into public.transmissions (author_id, content) values ('30000000-0000-4000-8000-000000000009', 'burst 4')$$, 'rate_limited');
select pg_temp.as_owner_with(null);
update public.app_settings set value = '30'::jsonb where key = 'limits.posts_per_hour';

-- ── M-5: link preview cache ─────────────────────────────────────────────
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('M-5: link_previews (urls of private posts) is not readable through the API',
  $$select url from public.link_previews limit 1$$, 'permission denied');

-- ── M-6: Soul Match ─────────────────────────────────────────────────────
select pg_temp.as_owner_with(null);
insert into public.dating_profiles (user_id, identity, show_me, age, city, age_confirmed_18) values
  ('30000000-0000-4000-8000-000000000002', 'woman', 'women', 29, 'Berlin', true),
  ('30000000-0000-4000-8000-000000000001', 'man', 'women', 31, 'Haifa', true);
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
select pg_temp.check('M-6: another participant''s Soul Match profile is not readable directly',
  (select count(*) = 0 from public.dating_profiles where user_id = '30000000-0000-4000-8000-000000000002'));
select pg_temp.must_fail('M-6: likes must be mutually compatible',
  $$select public.dating_like('30000000-0000-4000-8000-000000000002')$$, 'not in your Soul Match deck');

-- ── M-7 / M-10: communities ─────────────────────────────────────────────
select pg_temp.as_owner_with(null);
insert into public.communities (id, slug, name, owner_id, visibility) values
  ('33000000-0000-4000-8000-000000000001', 'sf-restricted', 'SF restricted', '30000000-0000-4000-8000-000000000007', 'restricted'),
  ('33000000-0000-4000-8000-000000000002', 'sf-private', 'SF private', '30000000-0000-4000-8000-000000000007', 'private');
insert into public.community_members (community_id, user_id, role) values
  ('33000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000009', 'member')
  on conflict do nothing;
insert into public.community_bans (community_id, user_id) values ('33000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000009');
insert into public.transmissions (id, author_id, content, community_id) values
  ('32000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000007', 'restricted community post', '33000000-0000-4000-8000-000000000001'),
  ('32000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000007', 'second community post', '33000000-0000-4000-8000-000000000001'),
  ('32000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000007', 'said only to the private group', '33000000-0000-4000-8000-000000000002');
select pg_temp.as_user('30000000-0000-4000-8000-000000000009');
select pg_temp.must_fail('M-7: a banned being cannot reply inside the community',
  $$insert into public.transmissions (author_id, content, parent_id) values ('30000000-0000-4000-8000-000000000009', 'banned reply', '32000000-0000-4000-8000-000000000010')$$, 'banned');
select pg_temp.as_user('30000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('M-7: non-members cannot reply in a restricted community',
  $$insert into public.transmissions (author_id, content, parent_id) values ('30000000-0000-4000-8000-000000000001', 'outsider reply', '32000000-0000-4000-8000-000000000010')$$, 'join the community');
-- staff (platform) removal cannot be undone by the community owner
select pg_temp.as_owner_with('30000000-0000-4000-8000-000000000008');
update public.transmissions set moderation_state = 'removed', moderation_reason = 'community guidelines violation: scam link', moderated_at = now()
 where id = '32000000-0000-4000-8000-000000000010';
select pg_temp.as_user('30000000-0000-4000-8000-000000000007');
select pg_temp.must_fail('M-10: community owners cannot restore a Trust & Safety removal',
  $$select public.community_manage('33000000-0000-4000-8000-000000000001', 'restore_post', null, '32000000-0000-4000-8000-000000000010')$$, '.');
select public.community_manage('33000000-0000-4000-8000-000000000001', 'remove_post', null, '32000000-0000-4000-8000-000000000011', 'off topic');
select public.community_manage('33000000-0000-4000-8000-000000000001', 'restore_post', null, '32000000-0000-4000-8000-000000000011');
select pg_temp.as_owner_with(null);
select pg_temp.check('M-10: community moderators can still restore their own removals',
  (select moderation_state = 'visible' from public.transmissions where id = '32000000-0000-4000-8000-000000000011'));
select pg_temp.check('M-10: the staff removal is still in place',
  (select moderation_state = 'removed' and moderation_scope = 'platform' from public.transmissions where id = '32000000-0000-4000-8000-000000000010'));

-- ── L-11: deleting a private community never widens its posts' audience ──
delete from public.communities where id = '33000000-0000-4000-8000-000000000002';
select pg_temp.check('L-11: posts of a deleted private community are hidden, not re-audienced',
  (select moderation_state = 'removed' and visibility = 'public' from public.transmissions where id = '32000000-0000-4000-8000-000000000012'));

-- ── I-1: editing and polls work; L-4 URLs validated on edit ─────────────
select pg_temp.as_user('30000000-0000-4000-8000-000000000003');
update public.transmissions set content = 'public post A (edited)' where id = '32000000-0000-4000-8000-000000000002';
select pg_temp.as_owner_with(null);
select pg_temp.check('I-1: authors can edit their posts and the revision is kept',
  (select edit_count = 1 from public.transmissions where id = '32000000-0000-4000-8000-000000000002')
  and exists (select 1 from public.transmission_revisions where transmission_id = '32000000-0000-4000-8000-000000000002' and content = 'public post A'));
select pg_temp.as_user('30000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('L-4: javascript: links are rejected on edit',
  $$update public.transmissions set link_url = 'javascript:alert(1)//' where id = '32000000-0000-4000-8000-000000000002'$$, 'http');
create temp table t_poll as select public.create_poll('32000000-0000-4000-8000-000000000002', array['yes', 'no']) as pid;
select pg_temp.as_owner_with(null);
select pg_temp.check('I-1: create_poll works and marks the post as a poll',
  (select post_type = 'poll' from public.transmissions where id = '32000000-0000-4000-8000-000000000002')
  and (select count(*) = 2 from public.poll_options where poll_id = (select pid from t_poll)));

-- ── L-3: followers-only quote does not leak to the quoted author ────────
select pg_temp.as_user('30000000-0000-4000-8000-000000000005');
insert into public.transmissions (author_id, content, visibility, quote_of)
values ('30000000-0000-4000-8000-000000000005', 'FOLLOWERS-ONLY gossip', 'followers', '32000000-0000-4000-8000-000000000002');
select pg_temp.as_owner_with(null);
select pg_temp.check('L-3: no quote notification (with excerpt) to an author who cannot see the quote',
  not exists (select 1 from public.notifications where user_id = '30000000-0000-4000-8000-000000000003' and type = 'quote'));

-- ── L-5 / L-9: profiles ─────────────────────────────────────────────────
select pg_temp.as_user('30000000-0000-4000-8000-000000000009');
update public.profiles set onboarding_complete = false, display_name = E'Alienbook ‮Official​ Support\u0007'
 where id = '30000000-0000-4000-8000-000000000009';
select pg_temp.as_owner_with(null);
select pg_temp.check('L-5: onboarding_complete cannot be switched back off',
  (select onboarding_complete from public.profiles where id = '30000000-0000-4000-8000-000000000009'));
select pg_temp.check('L-9: bidi/zero-width/control characters are stripped from display names',
  (select display_name = 'Alienbook Official Support' from public.profiles where id = '30000000-0000-4000-8000-000000000009'),
  (select display_name from public.profiles where id = '30000000-0000-4000-8000-000000000009'));

-- ── hashtags in every script (000820) ──────────────────────────────────
select pg_temp.as_user('30000000-0000-4000-8000-000000000003');
insert into public.transmissions (id, author_id, content) values
  ('32000000-0000-4000-8000-000000000020', '30000000-0000-4000-8000-000000000003', E'שלום #שָׁלוֹם #हिंदी #Café foo#bar x/#y &#39; #ok_1');
select pg_temp.as_owner_with(null);
select pg_temp.check('hashtags: any script incl. vowel points; glued, URL-fragment and entity forms ignored',
  (select array_agg(tag order by tag) from public.transmission_hashtags where transmission_id = '32000000-0000-4000-8000-000000000020')
    = (select array_agg(x order by x) from unnest(array['שָׁלוֹם', 'हिंदी', 'café', 'ok_1']) x),
  (select array_agg(tag order by tag)::text from public.transmission_hashtags where transmission_id = '32000000-0000-4000-8000-000000000020'));

-- ── search respects visibility (000810: ids found as owner, rows read under RLS) ──
select pg_temp.as_owner_with(null);
insert into public.transmissions (id, author_id, content, visibility) values
  ('32000000-0000-4000-8000-000000000030', '30000000-0000-4000-8000-000000000003', 'zebraquartz followers only', 'followers'),
  ('32000000-0000-4000-8000-000000000031', '30000000-0000-4000-8000-000000000003', 'zebraquartz public', 'public');
insert into public.follows (follower_id, following_id) values ('30000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000003')
  on conflict do nothing;
select pg_temp.as_user('30000000-0000-4000-8000-000000000004');
create temp table t_s1 as select public.search('zebraquartz', 'posts', 20) as r;
select pg_temp.as_user('30000000-0000-4000-8000-000000000006');
create temp table t_s2 as select public.search('zebraqu', 'posts', 20) as r;
select pg_temp.as_owner_with(null);
select pg_temp.check('search: a stranger finds only the public post (followers-only stays hidden)',
  (select jsonb_array_length(r -> 'posts') = 1 and (r -> 'posts' -> 0 ->> 'id') = '32000000-0000-4000-8000-000000000031' from t_s1),
  (select (r -> 'posts')::text from t_s1));
select pg_temp.check('search: a follower finds both (prefix match on the last word)',
  (select jsonb_array_length(r -> 'posts') = 2 from t_s2));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner_with(null);
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'security fix tests failed'; end if; end $$;
rollback;
