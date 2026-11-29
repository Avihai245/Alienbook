-- Profile & personal area (20261130000500): insights are owner-only and count real events; the profile
-- privacy matrix (public / protected / blocked both ways / muted / suspended / demo); notification grouping
-- with exact unread counts; export_my_data returns only the caller's data.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/personal_area.test.sql
begin;
set client_min_messages = warning;

create temp table t_results (name text, ok boolean, detail text);
create temp table t_keep (k text primary key, v jsonb);
grant all on t_results, t_keep to anon, authenticated;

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
begin insert into t_results values (_name, coalesce(_ok, false), case when coalesce(_ok, false) then null else _detail end); end $$;
create function pg_temp.keep(_k text, _v jsonb) returns void language plpgsql as $$
begin insert into t_keep values (_k, _v) on conflict (k) do update set v = excluded.v; end $$;
create function pg_temp.k(_k text) returns jsonb language sql as $$ select v from t_keep where k = _k $$;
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

-- ── fixtures ────────────────────────────────────────────────────────────
-- 1 owner (public) · 2-5 fans · 6 protected · 7 blocker · 8 suspended · 9 stranger
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('5a000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'pa_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'pa_' || h)::jsonb, now(), now()
  from (values (1,'owner'), (2,'fan1'), (3,'fan2'), (4,'fan3'), (5,'fan4'), (6,'prot'), (7,'blocker'), (8,'susp'), (9,'stranger')) v(n, h);
update public.profiles set onboarding_complete = true, bio = 'bio of ' || handle, location = 'Sirius'
 where id::text like '5a000000-0000-4000-8000-00000000000%';
update public.profiles set is_protected = true where id = '5a000000-0000-4000-8000-000000000006';
update public.profiles set account_status = 'suspended', suspended_until = now() + interval '7 days' where id = '5a000000-0000-4000-8000-000000000008';

insert into public.transmissions (id, author_id, content) values
  ('5a100000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001', 'pa owner post one'),
  ('5a100000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000001', 'pa owner post two'),
  ('5a100000-0000-4000-8000-000000000003', '5a000000-0000-4000-8000-000000000009', 'pa stranger post'),
  ('5a100000-0000-4000-8000-000000000004', '5a000000-0000-4000-8000-000000000006', 'pa protected post');
-- fan1 follows the protected being (approved follower)
insert into public.follows (follower_id, following_id) values ('5a000000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000006');
insert into public.blocks (blocker_id, blocked_id) values ('5a000000-0000-4000-8000-000000000007', '5a000000-0000-4000-8000-000000000002');

-- ════════════════════════════════════════════════════════════════════════
-- 1. INSIGHTS
-- ════════════════════════════════════════════════════════════════════════
-- real events, made by the beings themselves through the public API
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select public.record_post_views(array['5a100000-0000-4000-8000-000000000001', '5a100000-0000-4000-8000-000000000002']::uuid[]);
select public.record_post_views(array['5a100000-0000-4000-8000-000000000001']::uuid[]);   -- same day: not counted twice
select public.toggle_reaction('5a100000-0000-4000-8000-000000000001', 'resonate', 'ignite', true);
select public.toggle_reaction('5a100000-0000-4000-8000-000000000001', 'codex', null, true);
select public.follow_user('5a000000-0000-4000-8000-000000000001');
insert into public.transmissions (author_id, content, parent_id) values ('5a000000-0000-4000-8000-000000000002', 'pa reply from fan1', '5a100000-0000-4000-8000-000000000001');
select public.record_profile_visit('pa_owner');
select public.record_profile_visit('pa_owner');                                            -- same day: one visit
select pg_temp.as_user('5a000000-0000-4000-8000-000000000003');
select public.record_post_views(array['5a100000-0000-4000-8000-000000000001']::uuid[]);
select public.toggle_reaction('5a100000-0000-4000-8000-000000000001', 'resonate', null, true);
select public.toggle_reaction('5a100000-0000-4000-8000-000000000002', 'activate', null, true);
select public.follow_user('5a000000-0000-4000-8000-000000000001');
select public.record_profile_visit('@PA_Owner');
-- the owner's own views, reactions, replies and visits never count
select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');
select public.record_post_views(array['5a100000-0000-4000-8000-000000000001']::uuid[]);
select public.toggle_reaction('5a100000-0000-4000-8000-000000000001', 'resonate', null, true);
insert into public.transmissions (author_id, content, parent_id) values ('5a000000-0000-4000-8000-000000000001', 'pa own reply', '5a100000-0000-4000-8000-000000000001');
select public.record_profile_visit('pa_owner');
-- a blocked visitor is not counted for the blocker
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select public.record_profile_visit('pa_blocker');

select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');
select pg_temp.keep('a', public.creator_analytics(7));
select pg_temp.keep('p1', public.post_insights('5a100000-0000-4000-8000-000000000001'));
select pg_temp.check('insights: views and reach count other beings once per post per day',
  (pg_temp.k('a') #>> '{window,views}')::int = 3 and (pg_temp.k('a') #>> '{window,reach}')::int = 2 and (pg_temp.k('a') ->> 'reach_exact')::boolean,
  pg_temp.k('a') -> 'window' #>> '{}');
select pg_temp.check('insights: engagement by type (own reaction and own reply excluded)',
  pg_temp.k('a') #> '{window,reactions}' = '{"resonate":2,"activate":1,"transmit":0,"codex":1}'::jsonb
  and (pg_temp.k('a') #>> '{window,replies}')::int = 1 and (pg_temp.k('a') #>> '{window,engagements}')::int = 5,
  pg_temp.k('a') -> 'window' #>> '{}');
select pg_temp.check('insights: follower growth by day ends at the current follower count',
  (pg_temp.k('a') #>> '{window,new_followers}')::int = 2 and (pg_temp.k('a') #>> '{totals,followers}')::int = 2
  and jsonb_array_length(pg_temp.k('a') -> 'series') = 7
  and (pg_temp.k('a') #>> '{series,6,followers}')::int = 2 and (pg_temp.k('a') #>> '{series,5,followers}')::int = 0
  and (pg_temp.k('a') #>> '{series,6,new_followers}')::int = 2 and (pg_temp.k('a') #>> '{series,6,views}')::int = 3,
  pg_temp.k('a') -> 'series' ->> 6);
select pg_temp.check('insights: profile visits are counted once per visitor per day, never the owner',
  (pg_temp.k('a') #>> '{window,profile_visits}')::int = 2, pg_temp.k('a') #>> '{window,profile_visits}');
select pg_temp.check('insights: top posts are ranked by views in the period',
  pg_temp.k('a') #>> '{top_posts,0,id}' = '5a100000-0000-4000-8000-000000000001' and (pg_temp.k('a') #>> '{top_posts,0,views}')::int = 2
  and jsonb_array_length(pg_temp.k('a') -> 'top_posts') = 2, pg_temp.k('a') -> 'top_posts' #>> '{}');
select pg_temp.check('post insights: the author sees views, reach, reactions by glyph, replies',
  (pg_temp.k('p1') ->> 'views')::int = 2 and (pg_temp.k('p1') ->> 'viewers')::int = 2
  and (pg_temp.k('p1') #>> '{reactions,resonate}')::int = 2 and (pg_temp.k('p1') #>> '{reactions,variants,ignite}')::int = 1
  and (pg_temp.k('p1') #>> '{reactions,codex}')::int = 1 and (pg_temp.k('p1') ->> 'replies')::int = 1
  and (pg_temp.k('p1') ->> 'engagements')::int = 4, pg_temp.k('p1') #>> '{}');
select pg_temp.check('post insights: no viewer identities anywhere in the payload',
  pg_temp.k('p1')::text !~ '5a000000-0000-4000-8000-00000000000[2-9]' and pg_temp.k('a')::text !~ '5a000000-0000-4000-8000-00000000000[2-9]');

-- removing a reaction / unfollowing is reflected
select pg_temp.as_user('5a000000-0000-4000-8000-000000000003');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000001', 'resonate', null, false);
select public.unfollow_user('5a000000-0000-4000-8000-000000000001');
select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');
select pg_temp.keep('a2', public.creator_analytics(7));
select pg_temp.check('insights: an undone reaction and an unfollow are reflected (lost followers, net growth)',
  (pg_temp.k('a2') #>> '{window,reactions,resonate}')::int = 1 and (pg_temp.k('a2') #>> '{window,lost_followers}')::int = 1
  and (pg_temp.k('a2') #>> '{window,net_followers}')::int = 1 and (pg_temp.k('a2') #>> '{totals,followers}')::int = 1,
  pg_temp.k('a2') -> 'window' #>> '{}');

-- isolation
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.keep('s', public.creator_analytics(7));
select pg_temp.check('insights: another being gets only their own (empty) numbers',
  (pg_temp.k('s') #>> '{window,views}')::int = 0 and (pg_temp.k('s') #>> '{window,engagements}')::int = 0
  and (pg_temp.k('s') #>> '{window,profile_visits}')::int = 0 and pg_temp.k('s')::text !~ 'pa owner post',
  pg_temp.k('s') -> 'window' #>> '{}');
select pg_temp.must_fail('post insights: refused for someone else''s transmission',
  $$select public.post_insights('5a100000-0000-4000-8000-000000000001')$$, 'only available for your own');
select pg_temp.must_fail('post insights: same refusal for an id that does not exist',
  $$select public.post_insights('5a100000-0000-4000-8000-0000000000ff')$$, 'only available for your own');
select pg_temp.must_fail('insights: the daily rollup table is not readable directly',
  $$select count(*) from public.insights_daily$$, 'permission denied');
select pg_temp.must_fail('insights: internal refresh is not callable by clients',
  $$select private.insights_refresh('5a000000-0000-4000-8000-000000000001')$$, 'permission denied');
select pg_temp.must_fail('insights: counters cannot be bumped by clients',
  $$select private.insights_bump('5a000000-0000-4000-8000-000000000009', current_date, 'views', 1000)$$, 'permission denied');
select pg_temp.as_anon();
select pg_temp.must_fail('insights: anonymous callers are refused', $$select public.creator_analytics(7)$$, 'permission denied|sign in');
select pg_temp.must_fail('post insights: anonymous callers are refused',
  $$select public.post_insights('5a100000-0000-4000-8000-000000000001')$$, 'permission denied|sign in');
select pg_temp.as_owner();
select pg_temp.check('profile visits: no (visitor, profile) pair is stored anywhere',
  not exists (select 1 from information_schema.columns c where c.table_schema in ('public', 'private')
               and c.table_name in ('profile_visit_tokens', 'insights_daily') and c.column_name ~ 'visitor|viewer_id')
  and (select count(*) from private.profile_visit_tokens) >= 2);

-- ════════════════════════════════════════════════════════════════════════
-- 2. PROFILE PRIVACY MATRIX
-- ════════════════════════════════════════════════════════════════════════
-- public profile, signed-out and signed-in
select pg_temp.as_anon();
select pg_temp.keep('g_pub', public.get_profile('pa_owner'));
select pg_temp.check('profile: a guest sees a public profile and may view posts and lists, cannot follow or message',
  pg_temp.k('g_pub') ->> 'bio' = 'bio of pa_owner' and (pg_temp.k('g_pub') #>> '{viewer,can_view_posts}')::boolean
  and (pg_temp.k('g_pub') #>> '{viewer,can_view_lists}')::boolean and not (pg_temp.k('g_pub') #>> '{viewer,can_follow}')::boolean
  and not (pg_temp.k('g_pub') #>> '{viewer,can_message}')::boolean and not (pg_temp.k('g_pub') #>> '{viewer,limited}')::boolean,
  pg_temp.k('g_pub') -> 'viewer' #>> '{}');
select pg_temp.keep('g_prot', public.get_profile('pa_prot'));
select pg_temp.check('profile: a guest cannot view a protected being''s posts or lists',
  not (pg_temp.k('g_prot') #>> '{viewer,can_view_posts}')::boolean and not (pg_temp.k('g_prot') #>> '{viewer,can_view_lists}')::boolean
  and pg_temp.k('g_prot') ->> 'pinned_id' is null);
select pg_temp.check('follow list: hidden from a guest for a protected being',
  (select (r ->> 'private')::boolean and r ->> 'reason' = 'protected' and jsonb_array_length(r -> 'items') = 0 from public.get_follow_list('pa_prot', 'followers') r));

-- protected + not following / approved follower
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.keep('n_prot', public.get_profile('pa_prot'));
select pg_temp.check('profile: protected + not following → no posts, no lists, can request to follow',
  not (pg_temp.k('n_prot') #>> '{viewer,can_view_posts}')::boolean and not (pg_temp.k('n_prot') #>> '{viewer,can_view_lists}')::boolean
  and (pg_temp.k('n_prot') #>> '{viewer,can_follow}')::boolean and not (pg_temp.k('n_prot') #>> '{viewer,following}')::boolean,
  pg_temp.k('n_prot') -> 'viewer' #>> '{}');
select pg_temp.check('follow list: hidden for protected + not following',
  (select (r ->> 'private')::boolean and r ->> 'reason' = 'protected' from public.get_follow_list('pa_prot', 'followers') r));
select pg_temp.check('feed: protected posts are not served to a non-follower',
  (select jsonb_array_length(r -> 'items') = 0 from public.get_feed('profile_posts', 30, null, null, 0, null, 'pa_prot') r));
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select pg_temp.keep('f_prot', public.get_profile('pa_prot'));
select pg_temp.check('profile: protected + approved follower → posts and lists visible',
  (pg_temp.k('f_prot') #>> '{viewer,can_view_posts}')::boolean and (pg_temp.k('f_prot') #>> '{viewer,can_view_lists}')::boolean
  and (pg_temp.k('f_prot') #>> '{viewer,following}')::boolean, pg_temp.k('f_prot') -> 'viewer' #>> '{}');
select pg_temp.check('follow list: an approved follower sees the protected being''s followers',
  (select r ->> 'private' is null and jsonb_array_length(r -> 'items') = 1 from public.get_follow_list('pa_prot', 'followers') r));
select pg_temp.check('feed: protected posts are served to an approved follower',
  (select jsonb_array_length(r -> 'items') = 1 from public.get_feed('profile_posts', 30, null, null, 0, null, 'pa_prot') r));

-- blocked: viewer was blocked by the profile owner (QA-13)
select pg_temp.keep('b_by', public.get_profile('pa_blocker'));
select pg_temp.check('profile: blocked_by is exposed to the blocked viewer; no follow, no message, no posts, reduced card',
  (pg_temp.k('b_by') #>> '{viewer,blocked_by}')::boolean and not (pg_temp.k('b_by') #>> '{viewer,blocked}')::boolean
  and (pg_temp.k('b_by') #>> '{viewer,limited}')::boolean
  and not (pg_temp.k('b_by') #>> '{viewer,can_follow}')::boolean and not (pg_temp.k('b_by') #>> '{viewer,can_message}')::boolean
  and not (pg_temp.k('b_by') #>> '{viewer,can_view_posts}')::boolean and not (pg_temp.k('b_by') #>> '{viewer,can_view_lists}')::boolean
  and pg_temp.k('b_by') ->> 'bio' is null and pg_temp.k('b_by') ->> 'location' is null and (pg_temp.k('b_by') ->> 'followers_count')::int = 0
  and pg_temp.k('b_by') ->> 'handle' = 'pa_blocker', pg_temp.k('b_by') #>> '{}');
select pg_temp.check('follow list: hidden across a block', (select r ->> 'reason' = 'blocked' from public.get_follow_list('pa_blocker', 'following') r));
select pg_temp.must_fail('blocked viewer: follow is refused by the database, not only by the button',
  $$select public.follow_user('5a000000-0000-4000-8000-000000000007')$$, 'cannot follow');
select pg_temp.must_fail('blocked viewer: starting a conversation is refused by the database',
  $$select public.start_conversation('5a000000-0000-4000-8000-000000000007')$$, '.');
-- blocked: the viewer blocked the profile
select pg_temp.as_user('5a000000-0000-4000-8000-000000000007');
select pg_temp.keep('b_i', public.get_profile('pa_fan1'));
select pg_temp.check('profile: the blocker sees their own block (blocked, not blocked_by), full card, no posts, no follow',
  (pg_temp.k('b_i') #>> '{viewer,blocked}')::boolean and not (pg_temp.k('b_i') #>> '{viewer,blocked_by}')::boolean
  and not (pg_temp.k('b_i') #>> '{viewer,limited}')::boolean and not (pg_temp.k('b_i') #>> '{viewer,can_view_posts}')::boolean
  and not (pg_temp.k('b_i') #>> '{viewer,can_follow}')::boolean and not (pg_temp.k('b_i') #>> '{viewer,can_message}')::boolean
  and pg_temp.k('b_i') ->> 'bio' = 'bio of pa_fan1', pg_temp.k('b_i') -> 'viewer' #>> '{}');
select pg_temp.check('profile: a third being is told nothing about other beings'' blocks',
  (select not (r #>> '{viewer,blocked}')::boolean and not (r #>> '{viewer,blocked_by}')::boolean from public.get_profile('pa_owner') r));

-- muted: nothing changes for either side except the viewer's own flag
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select public.set_mute('being', '5a000000-0000-4000-8000-000000000001', true);
select pg_temp.keep('m', public.get_profile('pa_owner'));
select pg_temp.check('profile: muted → flag for the muter only, profile fully visible',
  (pg_temp.k('m') #>> '{viewer,muted}')::boolean and (pg_temp.k('m') #>> '{viewer,can_view_posts}')::boolean
  and (pg_temp.k('m') #>> '{viewer,can_follow}')::boolean and pg_temp.k('m') ->> 'bio' is not null);
select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');
select pg_temp.check('profile: the muted being cannot tell they were muted',
  (select not (r #>> '{viewer,muted}')::boolean and r::text !~ 'muted_by' from public.get_profile('pa_stranger') r));

-- suspended account: reduced card for everyone else, full for the owner
select pg_temp.keep('susp', public.get_profile('pa_susp'));
select pg_temp.check('profile: a suspended account shows a reduced card (no bio, avatar, counts, posts) and cannot be followed or messaged',
  pg_temp.k('susp') ->> 'account_status' = 'suspended' and (pg_temp.k('susp') #>> '{viewer,limited}')::boolean
  and pg_temp.k('susp') ->> 'bio' is null and pg_temp.k('susp') ->> 'avatar_url' is null
  and not (pg_temp.k('susp') #>> '{viewer,can_view_posts}')::boolean and not (pg_temp.k('susp') #>> '{viewer,can_follow}')::boolean
  and not (pg_temp.k('susp') #>> '{viewer,can_message}')::boolean, pg_temp.k('susp') #>> '{}');
select pg_temp.check('follow list: unavailable for a suspended account', (select r ->> 'reason' = 'unavailable' from public.get_follow_list('pa_susp') r));
select pg_temp.as_user('5a000000-0000-4000-8000-000000000008');
select pg_temp.check('profile: a suspended being still sees their own full profile',
  (select (r #>> '{viewer,is_me}')::boolean and not (r #>> '{viewer,limited}')::boolean and r ->> 'bio' = 'bio of pa_susp' from public.get_profile('pa_susp') r));
select pg_temp.as_owner();
update public.profiles set account_status = 'banned', suspended_until = null where id = '5a000000-0000-4000-8000-000000000008';
select pg_temp.as_anon();
select pg_temp.check('profile: a banned account shows the same reduced card to guests',
  (select r ->> 'account_status' = 'banned' and (r #>> '{viewer,limited}')::boolean and r ->> 'bio' is null from public.get_profile('pa_susp') r));

-- demo beings: labelled, cannot be messaged
select pg_temp.as_owner();
update public.profiles set is_demo = true where id = '5a000000-0000-4000-8000-000000000005';
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.check('profile: a demo being is labelled, can be followed, cannot be messaged',
  (select (r ->> 'is_demo')::boolean and (r #>> '{viewer,can_follow}')::boolean and not (r #>> '{viewer,can_message}')::boolean from public.get_profile('pa_fan4') r));
select pg_temp.as_owner();
update public.profiles set is_demo = false where id = '5a000000-0000-4000-8000-000000000005';
-- who-can-message setting is reflected
insert into public.privacy_settings (user_id, who_can_dm) values ('5a000000-0000-4000-8000-000000000001', 'nobody')
  on conflict (user_id) do update set who_can_dm = excluded.who_can_dm;
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select pg_temp.check('profile: can_message follows the owner''s message setting',
  (select not (r #>> '{viewer,can_message}')::boolean from public.get_profile('pa_owner') r),
  (select r -> 'viewer' #>> '{}' from public.get_profile('pa_owner') r) || ' dm=' || coalesce(private.who_can('5a000000-0000-4000-8000-000000000001', 'dm'), 'null'));
select pg_temp.check('profile: unknown handle → null (the screen can tell "does not exist" from an error)', public.get_profile('pa_nobody_here') is null);
select pg_temp.check('my profile: private fields only through get_my_profile, and only mine',
  (select r ->> 'handle' = 'pa_fan1' and r ? 'privacy' and r ? 'notification_preferences' from public.get_my_profile() r));

-- ════════════════════════════════════════════════════════════════════════
-- 3. NOTIFICATIONS: grouping, unread counts, links, preferences
-- ════════════════════════════════════════════════════════════════════════
select pg_temp.as_owner();
delete from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009';
-- three beings resonate with the stranger's post, one activates it, one replies, two follow
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'resonate', null, true);
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'activate', null, true);
select public.follow_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.as_user('5a000000-0000-4000-8000-000000000003');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'resonate', 'awe', true);
insert into public.transmissions (author_id, content, parent_id) values ('5a000000-0000-4000-8000-000000000003', 'pa reply to stranger', '5a100000-0000-4000-8000-000000000003');
select pg_temp.as_user('5a000000-0000-4000-8000-000000000004');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'resonate', 'ignite', true);
select public.follow_user('5a000000-0000-4000-8000-000000000009');

select pg_temp.as_owner();
-- everything above happened in one transaction (one now()): spread the arrival times so "newest" is defined.
-- Moving rows in time also exercises head re-election.
update public.notifications set created_at = now() - interval '3 minutes' where user_id = '5a000000-0000-4000-8000-000000000009' and actor_id = '5a000000-0000-4000-8000-000000000002';
update public.notifications set created_at = now() - interval '2 minutes' where user_id = '5a000000-0000-4000-8000-000000000009' and actor_id = '5a000000-0000-4000-8000-000000000003';
update public.notifications set created_at = now() - interval '1 minute' where user_id = '5a000000-0000-4000-8000-000000000009' and actor_id = '5a000000-0000-4000-8000-000000000004';
select pg_temp.check('grouping: 7 rows written, one head per group',
  (select count(*) = 7 and count(*) filter (where is_head) = 4
          and count(*) filter (where is_head and group_key like 'reaction:%') = 1
          and count(*) filter (where is_head and group_key like 'new_follower:%') = 1
     from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009'),
  (select string_agg(type || ':' || is_head, ', ') from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009'));

select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.keep('n', public.get_notifications('all'));
select pg_temp.keep('u', public.get_unread_counts());
select pg_temp.check('grouping: the list has one item per group (reactions ×3, activation, reply, followers ×2)',
  jsonb_array_length(pg_temp.k('n') -> 'items') = 4, (select string_agg(i ->> 'type', ',') from jsonb_array_elements(pg_temp.k('n') -> 'items') i));
select pg_temp.check('grouping: "A and 2 others resonated" — count of distinct beings and the newest three actors',
  (select (i #>> '{group,count}')::int = 3 and jsonb_array_length(i #> '{group,actors}') = 3
          and i #>> '{group,actors,0,handle}' = 'pa_fan3' and i #>> '{actor,handle}' = 'pa_fan3'
     from jsonb_array_elements(pg_temp.k('n') -> 'items') i where i ->> 'type' = 'reaction'));
select pg_temp.check('grouping: followers of one day are grouped; a single activation carries no group',
  (select (i #>> '{group,count}')::int = 2 from jsonb_array_elements(pg_temp.k('n') -> 'items') i where i ->> 'type' = 'new_follower')
  and (select i -> 'group' = 'null'::jsonb from jsonb_array_elements(pg_temp.k('n') -> 'items') i where i ->> 'type' = 'activate'));
select pg_temp.check('unread: the badge equals the number of unread list items (4), not the number of rows (7)',
  (pg_temp.k('u') ->> 'notifications')::int = 4
  and (select count(*) from jsonb_array_elements(pg_temp.k('n') -> 'items') i where not (i ->> 'read')::boolean) = 4,
  pg_temp.k('u') #>> '{}');
select pg_temp.check('unread filter: returns the same unread items',
  (select jsonb_array_length(r -> 'items') = 4 from public.get_notifications('unread') r));
select pg_temp.check('mentions filter: replies only, never grouped',
  (select jsonb_array_length(r -> 'items') = 1 and r #>> '{items,0,type}' = 'comment' from public.get_notifications('mentions') r));

-- reading the grouped item reads every member
select pg_temp.keep('mark', to_jsonb(public.mark_notifications_read(array[(select (i ->> 'id')::uuid from jsonb_array_elements(pg_temp.k('n') -> 'items') i where i ->> 'type' = 'reaction')])));
select pg_temp.check('mark read: one list item read → whole group read, badge 4 → 3',
  pg_temp.k('mark') = '1'::jsonb and (public.get_unread_counts() ->> 'notifications')::int = 3
  and (select count(*) = 0 from public.notifications where user_id = (select auth.uid()) and group_key like 'reaction:%' and read is distinct from true));
-- a new reaction arrives in a read group: the group is unread again with a new head
select pg_temp.as_user('5a000000-0000-4000-8000-000000000005');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'resonate', 'laugh', true);
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.keep('n2', public.get_notifications('all'));
select pg_temp.check('grouping: a new arrival makes the group unread again, becomes its head, count 4, badge back to 4',
  (select not (i ->> 'read')::boolean and (i #>> '{group,count}')::int = 4 and i #>> '{actor,handle}' = 'pa_fan4'
     from jsonb_array_elements(pg_temp.k('n2') -> 'items') i where i ->> 'type' = 'reaction')
  and jsonb_array_length(pg_temp.k('n2') -> 'items') = 4 and (public.get_unread_counts() ->> 'notifications')::int = 4,
  (select string_agg(i ->> 'type' || '/' || (i ->> 'read') || '/' || coalesce(i #>> '{group,count}', '-') || '/' || coalesce(i #>> '{actor,handle}', '-'), ', ') from jsonb_array_elements(pg_temp.k('n2') -> 'items') i));
-- the head's actor removes their account → the next newest row leads the group
select pg_temp.as_owner();
delete from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009' and actor_id = '5a000000-0000-4000-8000-000000000005';
select pg_temp.check('grouping: deleting the head promotes the next newest row',
  (select count(*) filter (where is_head) = 1 and count(*) = 3 from public.notifications
    where user_id = '5a000000-0000-4000-8000-000000000009' and group_key like 'reaction:%'));
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.keep('before_all', public.get_unread_counts());
select pg_temp.keep('mark_all', to_jsonb(public.mark_notifications_read()));
select pg_temp.check('mark all read: returns the number of list items read, badge 0, every item read',
  pg_temp.k('mark_all') = pg_temp.k('before_all') -> 'notifications' and (public.get_unread_counts() ->> 'notifications')::int = 0
  and (select count(*) = 0 from jsonb_array_elements(public.get_notifications('all') -> 'items') i where not (i ->> 'read')::boolean),
  pg_temp.k('mark_all')::text || ' vs ' || (pg_temp.k('before_all') #>> '{}') || ' after ' || (public.get_unread_counts() #>> '{}'));

-- isolation
select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select pg_temp.check('notifications: another being cannot read or mark mine',
  (select count(*) = 0 from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009')
  and public.mark_notifications_read(array(select id from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009')) = 0
  and (select r::text !~ 'pa reply to stranger' from public.get_notifications('all') r));
select pg_temp.must_fail('notifications: is_head / group_key cannot be forged by the recipient',
  $$update public.notifications set is_head = false, group_key = 'x' where user_id = (select auth.uid())$$, 'permission denied');

-- system notices (Support, reduced reach) carry { text, href }
select pg_temp.as_owner();
select private.notify('5a000000-0000-4000-8000-000000000009', null, 'system', 'support_ticket', gen_random_uuid(),
  jsonb_build_object('text', 'Support replied to your request.', 'href', '/support/tickets/abc'), 'pa-test-support');
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.check('system notice: delivered ungrouped with its text and link, counted once',
  (select r #>> '{items,0,type}' = 'system' and r #>> '{items,0,payload,href}' = '/support/tickets/abc' and r #> '{items,0,group}' = 'null'::jsonb
          and r #> '{items,0,actor}' = 'null'::jsonb from public.get_notifications('all') r)
  and (public.get_unread_counts() ->> 'notifications')::int = 1);

-- preferences are honoured at write time
select pg_temp.as_owner();
insert into public.notification_preferences (user_id, reactions, follows) values ('5a000000-0000-4000-8000-000000000009', false, false)
  on conflict (user_id) do update set reactions = false, follows = false;
select pg_temp.as_user('5a000000-0000-4000-8000-000000000006');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'resonate', null, true);
select public.follow_user('5a000000-0000-4000-8000-000000000009');
insert into public.transmissions (author_id, content, parent_id) values ('5a000000-0000-4000-8000-000000000006', 'pa reply while reactions are off', '5a100000-0000-4000-8000-000000000003');
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select pg_temp.check('preferences: reactions and follows off → not notified; replies still on → notified',
  (select count(*) filter (where n.type in ('reaction', 'new_follower')) = 0 and count(*) filter (where n.type = 'comment') = 1
     from public.notifications n where n.actor_id = '5a000000-0000-4000-8000-000000000006')
  and (public.get_unread_counts() ->> 'notifications')::int = 2);
-- a muted being does not notify
select pg_temp.as_user('5a000000-0000-4000-8000-000000000009');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000002', 'resonate', null, true);   -- stranger muted owner earlier; owner did not mute stranger
select pg_temp.as_user('5a000000-0000-4000-8000-000000000001');
select public.toggle_reaction('5a100000-0000-4000-8000-000000000003', 'activate', null, true);
select pg_temp.as_owner();
select pg_temp.check('mute: the muted being''s activity does not notify the muter',
  not exists (select 1 from public.notifications where user_id = '5a000000-0000-4000-8000-000000000009' and actor_id = '5a000000-0000-4000-8000-000000000001'));

-- ════════════════════════════════════════════════════════════════════════
-- 4. DATA EXPORT
-- ════════════════════════════════════════════════════════════════════════
select pg_temp.as_owner();
select to_regprocedure('private.support_export(uuid)') is not null as has_support \gset
select to_regclass('public.key_backups') is not null as has_backups \gset
select to_regclass('public.story_views') is not null as has_stories \gset
\if :has_support
insert into public.support_tickets (id, requester_id, category, subject) values
  ('5a200000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000002', 'account', 'pa fan1 ticket'),
  ('5a200000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000003', 'account', 'pa fan2 ticket');
insert into public.support_messages (ticket_id, author_id, author_role, kind, internal, body) values
  ('5a200000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000002', 'requester', 'message', false, 'pa fan1 asks for help'),
  ('5a200000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000004', 'staff', 'message', false, 'pa staff public answer'),
  ('5a200000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000004', 'staff', 'note', true, 'pa INTERNAL note'),
  ('5a200000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000003', 'requester', 'message', false, 'pa fan2 private question');
\endif
-- key_backups belongs to the messaging workstream: fill every NOT NULL column it has today by type, so this
-- fixture keeps working when that table gains or renames a secret column.
\if :has_backups
do $$
declare cols text; vals text;
begin
  select string_agg(quote_ident(c.column_name), ', ' order by c.ordinal_position),
         string_agg(case
           when c.column_name = 'user_id' then quote_literal('5a000000-0000-4000-8000-000000000002') || '::uuid'
           when c.column_name = 'method' then quote_literal('passphrase')
           when c.column_name = 'version' then '1'
           when c.column_name = 'key_fingerprint' then quote_literal(repeat('ab', 16))
           when c.column_name = 'ciphertext' then quote_literal('abk1:' || repeat('PASECRETBLOB', 4))
           when c.data_type = 'jsonb' then quote_literal('{"n":"pa-kdf-salt"}') || '::jsonb'
           when c.data_type = 'bytea' then 'decode(repeat(''cd'', 32), ''hex'')'
           when c.data_type like 'timestamp%' then 'now()'
           when c.data_type in ('smallint', 'integer', 'bigint') then '1'
           else quote_literal('pa-secret-text') end, ', ' order by c.ordinal_position)
    into cols, vals
    from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'key_backups';
  execute format('insert into public.key_backups (%s) values (%s)', cols, vals);
end $$;
\endif
select to_regclass('public.business_members') is not null and to_regclass('public.businesses') is not null as has_business \gset
\if :has_business
insert into public.businesses (id, name, created_by) values
  ('5a300000-0000-4000-8000-000000000001', 'pa fan1 shop', '5a000000-0000-4000-8000-000000000002'),
  ('5a300000-0000-4000-8000-000000000002', 'pa other shop', '5a000000-0000-4000-8000-000000000003');
insert into public.business_members (business_id, user_id, role) values
  ('5a300000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000002', 'owner'),
  ('5a300000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000003', 'owner');
\endif
select to_regclass('public.ad_impressions') is not null and to_regclass('public.ad_clicks') is not null
   and to_regclass('public.ad_hidden') is not null and to_regclass('public.ad_reports') is not null as has_ads \gset
\if :has_ads
-- an advertiser (fan2's business) and one creative; fan1 saw it twice, clicked once, hid it and reported it;
-- fan2 saw it too (must not appear in fan1's export)
insert into public.ad_accounts (id, owner_id, name, business_id) values
  ('5a400000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000003', 'pa ad account', '5a300000-0000-4000-8000-000000000002');
insert into public.ad_campaigns (id, account_id, name) values ('5a400000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000001', 'pa campaign');
insert into public.ad_creatives (id, campaign_id) values ('5a400000-0000-4000-8000-000000000003', '5a400000-0000-4000-8000-000000000002');
insert into public.ad_impressions (campaign_id, creative_id, viewer_id, user_id, day, cost_mc) values
  ('5a400000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000003', 'pa-viewer-key-1', '5a000000-0000-4000-8000-000000000002', current_date, 777001),
  ('5a400000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000003', 'pa-viewer-key-1', '5a000000-0000-4000-8000-000000000002', current_date, 777001),
  ('5a400000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000003', 'pa-viewer-key-2', '5a000000-0000-4000-8000-000000000003', current_date, 777001);
insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id, billable, invalid_reason, cost_mc) values
  ('5a400000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000003', 'pa-viewer-key-1', '5a000000-0000-4000-8000-000000000002', false, 'pa_invalid_reason', 777002);
insert into public.ad_hidden (user_id, campaign_id) values ('5a000000-0000-4000-8000-000000000002', '5a400000-0000-4000-8000-000000000002');
insert into public.ad_reports (creative_id, reporter_id, reason, details, status, resolution_note) values
  ('5a400000-0000-4000-8000-000000000003', '5a000000-0000-4000-8000-000000000002', 'misleading', 'pa report details', 'dismissed', 'pa STAFF resolution note');
\endif
\if :has_stories
insert into public.story_views (transmission_id, viewer_id) values ('5a100000-0000-4000-8000-000000000003', '5a000000-0000-4000-8000-000000000002');
\endif

select pg_temp.as_user('5a000000-0000-4000-8000-000000000002');
select pg_temp.keep('x', public.export_my_data());
select pg_temp.check('export: own account, profile, content, reactions, follows, blocks-by-me, notifications, insights, views',
  pg_temp.k('x') #>> '{account,email}' = 'pa_fan1@x.test' and pg_temp.k('x') #>> '{profile,handle}' = 'pa_fan1'
  and jsonb_array_length(pg_temp.k('x') -> 'transmissions') = 1 and jsonb_array_length(pg_temp.k('x') -> 'reactions') >= 3
  and jsonb_array_length(pg_temp.k('x') -> 'following') >= 2 and pg_temp.k('x') ? 'notifications' and pg_temp.k('x') ? 'insights_daily'
  and jsonb_array_length(pg_temp.k('x') -> 'post_views') = 2, (select string_agg(k, ',') from jsonb_object_keys(pg_temp.k('x')) k));
select pg_temp.check('export: nothing that belongs to another being (their content, email, tickets, who blocked me)',
  pg_temp.k('x')::text !~ 'pa owner post|pa stranger post|pa_owner@x.test|pa_fan2@x.test|pa fan2|pa reply to stranger'
  and pg_temp.k('x') -> 'blocks' = '[]'::jsonb);
\if :has_support
select pg_temp.check('export: own support requests with the public thread; internal notes and staff identities excluded',
  jsonb_array_length(pg_temp.k('x') -> 'support_requests') = 1 and pg_temp.k('x') #>> '{support_requests,0,subject}' = 'pa fan1 ticket'
  and jsonb_array_length(pg_temp.k('x') #> '{support_requests,0,messages}') = 2
  and pg_temp.k('x') #> '{support_requests,0,messages}' @> '[{"from":"you","body":"pa fan1 asks for help"},{"from":"support","body":"pa staff public answer"}]'::jsonb
  and pg_temp.k('x')::text !~ 'INTERNAL|assignee|5a000000-0000-4000-8000-000000000004', pg_temp.k('x') -> 'support_requests' #>> '{}');
\endif
\if :has_backups
select pg_temp.check('export: key backup metadata only — never the wrapped key, verifier or KDF parameters',
  pg_temp.k('x') #>> '{message_key_backups,0,method}' = 'passphrase' and pg_temp.k('x') #>> '{message_key_backups,0,key_fingerprint}' = repeat('ab', 16)
  and pg_temp.k('x')::text !~ 'PASECRETBLOB|pa-kdf-salt|cdcdcd|pa-secret-text|verifier|auth_hash', pg_temp.k('x') -> 'message_key_backups' #>> '{}');
\endif
\if :has_stories
select pg_temp.check('export: stories I viewed', jsonb_array_length(pg_temp.k('x') -> 'story_views') = 1);
\endif
\if :has_business
select pg_temp.check('export: my business memberships (name and role), not other businesses',
  pg_temp.k('x') -> 'business_memberships' @> '[{"business":"pa fan1 shop","role":"owner"}]'::jsonb
  and jsonb_array_length(pg_temp.k('x') -> 'business_memberships') = 1 and pg_temp.k('x')::text !~ 'pa other shop',
  pg_temp.k('x') -> 'business_memberships' #>> '{}');
\endif
\if :has_ads
select pg_temp.check('export: ads I saw, clicked, hid and reported — no cost, billing flags, viewer keys or staff notes',
  jsonb_array_length(pg_temp.k('x') -> 'ad_impressions') = 2 and jsonb_array_length(pg_temp.k('x') -> 'ad_clicks') = 1
  and jsonb_array_length(pg_temp.k('x') -> 'ads_hidden') = 1
  and pg_temp.k('x') -> 'ads_reported' @> '[{"reason":"misleading","details":"pa report details","status":"dismissed"}]'::jsonb
  and pg_temp.k('x')::text !~ '777001|777002|pa_invalid_reason|pa-viewer-key|STAFF resolution|billable|cost_mc|pa campaign|pa ad account',
  jsonb_build_object('i', pg_temp.k('x') -> 'ad_impressions', 'c', pg_temp.k('x') -> 'ad_clicks', 'r', pg_temp.k('x') -> 'ads_reported')::text);
\endif
select pg_temp.as_anon();
select pg_temp.must_fail('export: anonymous callers are refused', $$select public.export_my_data()$$, 'permission denied');

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'personal area tests failed'; end if; end $$;
rollback;
