-- Organic exposure model v2 (20261130000100): behaviour and permission tests.
-- NON-PRODUCTION databases only. One transaction, rolled back.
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
create function pg_temp.as_staff(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_owner() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{}', true); end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
create function pg_temp.must_fail(_name text, _sql text, _pattern text default '.') returns void language plpgsql as $$
declare msg text;
begin
  begin execute _sql; insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then get stacked diagnostics msg = message_text; insert into t_results values (_name, msg ~* _pattern, msg);
  end;
end $$;
-- position (1-based) and score of a post in the viewer's ranked pool
create function pg_temp.pos_of(_viewer uuid, _post uuid) returns double precision language sql as $$
  select x.rn::double precision from (select (f.post).id as id, row_number() over (order by f.pos) as rn from private.for_you(_viewer, false, false) f) x where x.id = _post;
$$;
create function pg_temp.score_of(_viewer uuid, _post uuid) returns double precision language sql as $$
  select f.score from private.for_you(_viewer, false, false) f where (f.post).id = _post;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures ────────────────────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('40000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'rk_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'rk_' || h)::jsonb, now(), now()
  from (values (1,'viewer'), (2,'friend'), (3,'star'), (4,'newbie'), (5,'spammed'), (6,'honest'), (7,'muted'), (8,'private'), (9,'staff'), (10,'mutual'), (11,'solo')) v(n, h);
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('41000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'rk_sock' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'rk_sock' || n)::jsonb, now(), now()
  from generate_series(1, 30) n;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('42000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'rk_elder' || n || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'rk_elder' || n)::jsonb, now(), now()
  from generate_series(1, 12) n;
update public.profiles set onboarding_complete = true where id::text like '40000000-0000-4000-8000-%' or id::text like '41000000-%' or id::text like '42000000-%';
-- everyone except the newbie and the sock puppets is an established account
update public.profiles set created_at = now() - interval '120 days'
 where (id::text like '40000000-0000-4000-8000-%' and id <> '40000000-0000-4000-8000-000000000004') or id::text like '42000000-%';
update public.profiles set is_protected = true where id = '40000000-0000-4000-8000-000000000008';
insert into public.user_roles (user_id, role) values ('40000000-0000-4000-8000-000000000009', 'admin');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values ('43000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009', 'rk', 'totp', 'verified', now(), now());
insert into private.staff_factor_approvals (factor_id, user_id) values ('43000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000009') on conflict do nothing;
insert into public.follows (follower_id, following_id) values
  ('40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002'),   -- viewer → friend
  ('40000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000010');   -- friend → mutual
insert into public.mutes (muter_id, target_type, target) values ('40000000-0000-4000-8000-000000000001', 'being', '40000000-0000-4000-8000-000000000007');

-- posts (as the database owner; every row starts at zero, so the counters are set right after)
insert into public.transmissions (id, author_id, content, created_at, resonate_count) values
  ('44000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'friend post', now() - interval '2 hours', 5),
  ('44000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000006', 'stranger post same engagement', now() - interval '2 hours', 5),
  ('44000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000004', 'first post of a brand new being', now() - interval '10 minutes', 0),
  ('44000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000007', 'muted author post', now() - interval '1 hour', 500),
  ('44000000-0000-4000-8000-000000000005', '40000000-0000-4000-8000-000000000005', 'boosted by sock puppets', now() - interval '3 hours', 0),
  ('44000000-0000-4000-8000-000000000006', '40000000-0000-4000-8000-000000000006', 'liked by established beings', now() - interval '3 hours', 0),
  ('44000000-0000-4000-8000-000000000007', '40000000-0000-4000-8000-000000000011', 'old but loved', now() - interval '6 days', 40),
  ('44000000-0000-4000-8000-000000000008', '40000000-0000-4000-8000-000000000011', 'conversation starter', now() - interval '5 hours', 2);
insert into public.transmissions (id, author_id, content, created_at, visibility) values
  ('44000000-0000-4000-8000-000000000009', '40000000-0000-4000-8000-000000000008', 'protected account post', now() - interval '1 hour', 'public');
insert into public.transmissions (id, author_id, content, created_at, resonate_count)
select ('45000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '40000000-0000-4000-8000-000000000003', 'star post ' || n, now() - make_interval(mins => 30 + n), 400
  from generate_series(1, 12) n;
update public.transmissions t set resonate_count = v.n from (values
  ('44000000-0000-4000-8000-000000000001'::uuid, 5), ('44000000-0000-4000-8000-000000000002', 5), ('44000000-0000-4000-8000-000000000004', 500),
  ('44000000-0000-4000-8000-000000000007', 40), ('44000000-0000-4000-8000-000000000008', 2)) v(id, n) where t.id = v.id;
update public.transmissions set resonate_count = 400 where id::text like '45000000-0000-4000-8000-%';
-- real reactions: 30 from accounts created minutes ago, 10 from established ones
insert into public.reactions (user_id, transmission_id, type)
select ('41000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '44000000-0000-4000-8000-000000000005', 'resonate' from generate_series(1, 30) n;
insert into public.reactions (user_id, transmission_id, type)
select ('42000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '44000000-0000-4000-8000-000000000006', 'resonate' from generate_series(1, 10) n;
select private.refresh_author_signals(50000);
create temp table t_nparams as select count(*) as n from private.ranking_params;
grant select on t_nparams to authenticated;

-- ── 1. relationships ────────────────────────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('in-network post outranks an out-of-network post with the same engagement and age',
  pg_temp.pos_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000001')
  < pg_temp.pos_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000002'));
select pg_temp.check('feed items carry rank_reason; the followed being''s post says "following"',
  (select x ->> 'rank_reason' from jsonb_array_elements(public.get_feed('best', 50) -> 'items') x where x ->> 'id' = '44000000-0000-4000-8000-000000000001') = 'following');

-- ── 2. first impressions for new posts / new voices ─────────────────────
-- (fixed positions depend on how many other fresh low-exposure posts exist, so check the mechanism itself)
select pg_temp.check('a brand-new being''s first post (0 engagement) is promoted into an exploration slot, far above its organic rank',
  (select (f.parts ->> 'explore_rank') is not null and f.pos < (f.parts ->> 'main_rank')::numeric / 2
     from private.for_you('40000000-0000-4000-8000-000000000001', false, true) f where (f.post).id = '44000000-0000-4000-8000-000000000003'),
  (select f.parts::text from private.for_you('40000000-0000-4000-8000-000000000001', false, true) f where (f.post).id = '44000000-0000-4000-8000-000000000003'));
select pg_temp.check('exploration slots appear every N positions (slot 1 is at position ≤ N)',
  (select min(x.rn) <= 8 from (select row_number() over (order by f.pos) rn, f.reason from private.for_you('40000000-0000-4000-8000-000000000001', false, false) f) x where x.reason = 'new_voice'));
select pg_temp.check('…and is labelled new_voice',
  (select f.reason from private.for_you('40000000-0000-4000-8000-000000000001', false, false) f where (f.post).id = '44000000-0000-4000-8000-000000000003') = 'new_voice');

-- ── 3. fake engagement ──────────────────────────────────────────────────
select pg_temp.as_owner();
select pg_temp.check('reactions from accounts younger than the trust age are counted as young',
  (select young_eng = 30 from public.transmission_stats where transmission_id = '44000000-0000-4000-8000-000000000005')
  and coalesce((select young_eng from public.transmission_stats where transmission_id = '44000000-0000-4000-8000-000000000006'), 0) = 0);
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('10 reactions from established beings outrank 30 from brand-new accounts',
  pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000006')
  > pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000005'));
select pg_temp.as_owner();
delete from public.reactions where transmission_id = '44000000-0000-4000-8000-000000000005' and user_id = '41000000-0000-4000-8000-000000000001';
select pg_temp.check('removing a young reaction keeps the counter symmetric',
  (select young_eng = 29 from public.transmission_stats where transmission_id = '44000000-0000-4000-8000-000000000005'));

-- ── 4. diversity ────────────────────────────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('one author cannot fill the page: 12 equally strong posts by one being do not take the first 8 places',
  (select count(*) from (select (f.post).author_id as a from private.for_you('40000000-0000-4000-8000-000000000001', false, false) f order by f.pos limit 8) x
    where x.a = '40000000-0000-4000-8000-000000000003') < 8);
select pg_temp.check('same-author decay is applied (diversity multiplier below 0.5 for later posts)',
  (select min((f.parts ->> 'diversity')::numeric) < 0.5 from private.for_you('40000000-0000-4000-8000-000000000001', false, true) f
    where (f.post).author_id = '40000000-0000-4000-8000-000000000003'));

-- ── 5. visibility is never widened by ranking ───────────────────────────
select pg_temp.check('muted author is absent', pg_temp.pos_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000004') is null);
select pg_temp.check('protected account''s post is absent for a non-follower',
  pg_temp.pos_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000009') is null);
select pg_temp.check('pages do not overlap',
  not exists (select 1 from jsonb_array_elements(public.get_feed('best', 10) -> 'items') a
               join jsonb_array_elements(public.get_feed('best', 10, null, null, 10) -> 'items') b on a ->> 'id' = b ->> 'id'));

-- ── 6. viewer feedback ──────────────────────────────────────────────────
create temp table t_before as
  select pg_temp.score_of('40000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000002') as star2,
         pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000007') as old_loved;
grant select on t_before to authenticated;
select public.toggle_reaction('45000000-0000-4000-8000-000000000001', 'dissonance');
select pg_temp.check('"Not interested" removes the post from the feed',
  pg_temp.pos_of('40000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000001') is null);
select pg_temp.check('…and lowers other posts by the same author (fatigue)',
  pg_temp.score_of('40000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000002') < 0.8 * (select star2 from t_before));
select pg_temp.as_owner();
insert into public.post_views (transmission_id, viewer_id) values ('44000000-0000-4000-8000-000000000007', '40000000-0000-4000-8000-000000000001');
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('an already-seen post is demoted',
  pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000007') < 0.6 * (select old_loved from t_before));

-- ── 7. staff controls ───────────────────────────────────────────────────
select pg_temp.must_fail('non-staff cannot read the ranking config', $$select public.admin_ranking_config()$$, 'permission denied');
select pg_temp.must_fail('non-staff cannot change ranking', $$select public.admin_set_ranking('ranking.w_reply', 10)$$, 'permission denied');
select pg_temp.must_fail('non-staff cannot limit reach', $$select public.admin_set_reach_limit('40000000-0000-4000-8000-000000000003', 0.25, 7, 'testing')$$, 'permission denied');
select pg_temp.must_fail('non-staff cannot preview another being''s feed', $$select public.admin_ranking_preview('rk_viewer')$$, 'permission denied');
select pg_temp.must_fail('viewer context of another being is refused', $$select * from private.viewer_context('40000000-0000-4000-8000-000000000002')$$, 'permission denied');
select pg_temp.as_staff('40000000-0000-4000-8000-000000000009');
select pg_temp.must_fail('ranking values are range-checked', $$select public.admin_set_ranking('ranking.half_life_hours', 0)$$, 'between');
select pg_temp.must_fail('unknown parameters are rejected', $$select public.admin_set_ranking('ranking.nope', 1)$$, 'unknown');
select pg_temp.check('config lists every parameter with value, default and limits',
  (select jsonb_array_length(public.admin_ranking_config()) = (select n from t_nparams))
  and (select bool_and(x ? 'min' and x ? 'max' and x ? 'default' and x ? 'value' and x ? 'label') from jsonb_array_elements(public.admin_ranking_config()) x));
create temp table t_prev as select public.admin_ranking_preview('rk_viewer', 'best', 100) as r;
select pg_temp.check('preview shows the being''s feed with a score breakdown and never invisible posts',
  (select jsonb_array_length(r) > 5 and (r -> 0 -> 'parts') ? 'quality' from t_prev)
  and not exists (select 1 from t_prev, jsonb_array_elements(r) x where x ->> 'id' in ('44000000-0000-4000-8000-000000000009', '44000000-0000-4000-8000-000000000004')));
-- replies weigh more after the change → the conversation starter climbs
select pg_temp.as_owner();
update public.transmissions set reply_count = 6 where id = '44000000-0000-4000-8000-000000000008';
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
create temp table t_b2 as select pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000008') as s;
grant select on t_b2 to authenticated;
select pg_temp.as_staff('40000000-0000-4000-8000-000000000009');
select public.admin_set_ranking('ranking.w_reply', 30);
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('changing a weight takes effect immediately',
  pg_temp.score_of('40000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000008') > 1.3 * (select s from t_b2));
select pg_temp.as_staff('40000000-0000-4000-8000-000000000009');
select public.admin_set_ranking('ranking.w_reply', null);
select pg_temp.as_owner();
select pg_temp.check('ranking changes and resets are audited',
  (select count(*) = 2 from public.admin_audit_log where action = 'ranking_update' and target_id = 'ranking.w_reply')
  and not exists (select 1 from public.app_settings where key = 'ranking.w_reply'));

-- reduced reach: transparent, audited, reversible
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
create temp table t_b3 as select pg_temp.score_of('40000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000003') as s;
grant select on t_b3 to authenticated;
select pg_temp.as_staff('40000000-0000-4000-8000-000000000009');
select pg_temp.must_fail('reach limit needs a reason', $$select public.admin_set_reach_limit('40000000-0000-4000-8000-000000000003', 0.25, 7, '')$$, 'reason');
select public.admin_set_reach_limit('40000000-0000-4000-8000-000000000003', 0.25, 7, 'repeated engagement bait');
select pg_temp.check('reduced-reach list shows the being', (select public.admin_list_reach_limits() @> '[{"handle":"rk_star"}]'::jsonb));
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('reduced reach lowers the author''s scores',
  pg_temp.score_of('40000000-0000-4000-8000-000000000001', '45000000-0000-4000-8000-000000000003') < 0.4 * (select s from t_b3));
select pg_temp.as_owner();
select pg_temp.check('the being is told and the action is audited',
  exists (select 1 from public.notifications where user_id = '40000000-0000-4000-8000-000000000003' and type = 'system' and payload ->> 'href' = '/safety/appeal')
  and exists (select 1 from public.admin_audit_log where action = 'reach_limit' and target_id = '40000000-0000-4000-8000-000000000003'));
select pg_temp.as_staff('40000000-0000-4000-8000-000000000009');
select public.admin_set_reach_limit('40000000-0000-4000-8000-000000000003', null, null, null);
select pg_temp.check('lifting restores full reach', (select jsonb_array_length(public.admin_list_reach_limits()) = 0
  or not public.admin_list_reach_limits() @> '[{"handle":"rk_star"}]'::jsonb));
select pg_temp.check('exposure health returns the documented metrics',
  (select public.admin_ranking_health(7) ?& array['views_total', 'unique_viewers', 'top1pct_author_view_share', 'new_creator_view_share', 'dissonance_rate']));

-- ── 8. reputation ───────────────────────────────────────────────────────
select pg_temp.as_owner();
update public.profiles set following_count = 2000, followers_count = 3 where id = '40000000-0000-4000-8000-000000000005';
select private.compute_reputation('40000000-0000-4000-8000-000000000005');
select pg_temp.check('mass-following accounts get a lower reputation than balanced ones',
  (select reputation from public.author_signals where author_id = '40000000-0000-4000-8000-000000000005')
  < 0.5 * (select reputation from public.author_signals where author_id = '40000000-0000-4000-8000-000000000006'));
select pg_temp.check('a new account starts with a lower reputation than an established one',
  (select reputation from public.author_signals where author_id = '40000000-0000-4000-8000-000000000004')
  < (select reputation from public.author_signals where author_id = '40000000-0000-4000-8000-000000000006'));
update public.transmissions set moderation_state = 'removed', moderation_reason = 'spam', moderated_at = now() where id = '44000000-0000-4000-8000-000000000002';
select pg_temp.check('a platform removal is a strike that halves reputation (recomputed by trigger)',
  (select strikes = 1 and reputation < 0.6 from public.author_signals where author_id = '40000000-0000-4000-8000-000000000006'));

-- ── 9. who to follow / trending ─────────────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('who-to-follow: a being followed by someone you follow comes first, with the reason',
  (select public.suggest_beings(5) -> 0 ->> 'handle' = 'rk_mutual' and public.suggest_beings(5) -> 0 ->> 'reason' = 'mutual'));
select pg_temp.check('who-to-follow never suggests followed or muted beings',
  not exists (select 1 from jsonb_array_elements(public.suggest_beings(30)) x where x ->> 'handle' in ('rk_friend', 'rk_muted', 'rk_viewer')));
select pg_temp.as_owner();
insert into public.transmissions (author_id, content, created_at)
select '40000000-0000-4000-8000-000000000011', 'solo spam #rksolo ' || n, now() - make_interval(mins => n) from generate_series(1, 9) n;
insert into public.transmissions (author_id, content, created_at)
select ('42000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'shared moment #rkshared', now() - make_interval(mins => n) from generate_series(1, 3) n;
insert into public.transmissions (author_id, content, created_at)
select ('41000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'sock tag #rksock', now() - make_interval(mins => n) from generate_series(2, 20) n;
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
create temp table t_tr as select public.get_trending(24, 30) -> 'hashtags' as h;
select pg_temp.check('trending ranks a tag used by 3 beings above one being repeating a tag 9 times',
  (select (select ord from jsonb_array_elements(h) with ordinality e(x, ord) where x ->> 'tag' = 'rkshared')
        < (select ord from jsonb_array_elements(h) with ordinality e(x, ord) where x ->> 'tag' = 'rksolo') from t_tr));
select pg_temp.check('tags pushed only by brand-new accounts do not trend',
  not exists (select 1 from t_tr, jsonb_array_elements(h) x where x ->> 'tag' = 'rksock'));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'ranking tests failed'; end if; end $$;
rollback;
