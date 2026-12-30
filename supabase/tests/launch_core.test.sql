-- Launch core (migration 20261230090000): practice karma, honest counts, living rooms, launch guards.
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
create function pg_temp.as_anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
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
create function pg_temp.value_of(_sql text) returns text language plpgsql as $$
declare v text; begin execute _sql into v; return v; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;


-- ── fixtures ────────────────────────────────────────────────────────────
-- 1 ann (author) · 2 ben · 3 cy (stranger) · 4 dan (suspended) · 5 fay (signed up today) · 6 stella (staff)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('5f000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'sec_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'sec_' || h)::jsonb, now(), now()
  from (values (1, 'ann'), (2, 'ben'), (3, 'cy'), (4, 'dan'), (5, 'fay'), (6, 'stella')) v(n, h);
update public.profiles set onboarding_complete = true, created_at = now() - interval '30 days' where id::text like '5f000000-0000-4000-8000-%';
update public.profiles set created_at = now(), onboarding_complete = false where id = '5f000000-0000-4000-8000-000000000005';
update public.profiles set invite_code = 'ANNCODE9' where id = '5f000000-0000-4000-8000-000000000001';

-- ── counts ──
insert into public.transmissions (id, author_id, content, resonate_count, transmit_count, reply_count)
values ('5f100000-0000-4000-8000-000000000001', '5f000000-0000-4000-8000-000000000001', 'seeded', 4000, 300, 9);
select pg_temp.check('counts: a trusted writer cannot seed likes, reposts or replies',
  (select resonate_count + transmit_count + reply_count = 0 from public.transmissions where id = '5f100000-0000-4000-8000-000000000001'));
insert into public.reactions (user_id, transmission_id, type) values ('5f000000-0000-4000-8000-000000000002', '5f100000-0000-4000-8000-000000000001', 'resonate');
select pg_temp.check('counts: a real like still counts', (select resonate_count = 1 from public.transmissions where id = '5f100000-0000-4000-8000-000000000001'));

-- ── practice ──
select pg_temp.as_user('5f000000-0000-4000-8000-000000000001');
create temp table s (k text, id uuid); 
insert into s select 'listen', public.start_practice('listen', 'ocean');
insert into s select 'play', public.start_practice('play', 'nback');
select pg_temp.check('practice: claiming an hour at once earns nothing', (public.log_practice((select id from s where k = 'listen'), 3600) ->> 'awarded') = '0');
select pg_temp.must_fail('practice: a game that does not exist', $$select public.start_practice('play', 'nope')$$, 'unknown game');
select pg_temp.must_fail('practice: no direct writes', $$insert into public.practice_sessions (user_id, kind, item) values (auth.uid(), 'listen', 'x')$$, 'permission denied');
select pg_temp.as_owner();
update public.practice_sessions set started_at = now() - interval '10 minutes' where user_id = '5f000000-0000-4000-8000-000000000001';
select pg_temp.as_user('5f000000-0000-4000-8000-000000000001');
select pg_temp.check('practice: under three minutes does not count', (public.log_practice((select id from s where k = 'listen'), 120) ->> 'awarded') = '0');
select pg_temp.check('practice: three minutes of listening earn 3', (public.log_practice((select id from s where k = 'listen'), 185) ->> 'awarded') = '3');
select pg_temp.check('practice: once a day', (public.log_practice((select id from s where k = 'listen'), 400) ->> 'awarded') = '0');
select pg_temp.check('practice: a brain game earns 3 and keeps the streak',
  (select j ->> 'awarded' = '3' and j ->> 'streak' = '1' and j ->> 'today' = '6' from (select public.log_practice((select id from s where k = 'play'), 60) j) x));
select pg_temp.check('practice: minutes add up', (public.my_practice() ->> 'listen_minutes') = '6');
select pg_temp.as_user('5f000000-0000-4000-8000-000000000002');
select pg_temp.must_fail('practice: another person''s session', format('select public.log_practice(%L, 200)', '00000000-0000-4000-8000-000000000001'), 'unknown session');
select pg_temp.check('practice: others cannot see sessions', (select count(*) = 0 from public.practice_sessions));

-- ── learning ──
select pg_temp.check('learning: a read earns 3', (public.record_learning('atlas:sirian', 'read') ->> 'awarded') = '3');
select pg_temp.check('learning: a check earns 1 whatever the score', (public.record_learning('atlas:sirian', 'quiz', 3) ->> 'awarded') = '1');
select pg_temp.must_fail('learning: an invented lineage', $$select public.record_learning('atlas:invented', 'read')$$, 'unknown piece');
select pg_temp.must_fail('learning: an invented lesson', $$select public.record_learning('lesson:invented:1', 'read')$$, 'unknown piece');

-- ── AI ceiling ──
select pg_temp.as_owner();
update public.app_settings set value = '3' where key = 'limits.ai_site_per_day';
delete from public.ai_usage where day = (now() at time zone 'utc')::date;
select pg_temp.as_user('5f000000-0000-4000-8000-000000000002');
select pg_temp.check('ai: under the ceiling', public.bump_ai_usage('ali', 2) and public.bump_ai_usage('ali', 2));
select pg_temp.check('ai: the personal cap holds', not public.bump_ai_usage('ali', 2));
select pg_temp.as_user('5f000000-0000-4000-8000-000000000003');
select pg_temp.check('ai: the third call of the site passes, the fourth does not', public.bump_ai_usage('ali', 50) and not public.bump_ai_usage('ali', 50));

-- ── reports, invites, usernames ──
select public.report_content('transmission', '5f100000-0000-4000-8000-000000000001', 'child_safety', null);
select pg_temp.as_user('5f000000-0000-4000-8000-000000000005');
select pg_temp.check('invite: a new account credits its inviter once', public.claim_invite('ANNCODE9') and not public.claim_invite('ANNCODE9'));
select pg_temp.as_user('5f000000-0000-4000-8000-000000000003');
select pg_temp.check('invite: an old account cannot', not public.claim_invite('ANNCODE9'));
select pg_temp.as_owner();
select pg_temp.check('report: child safety is first in the queue', (select priority = 1 from public.reports where reason = 'child_safety'));
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000', '5f000000-0000-4000-8000-000000000009', 'authenticated', 'authenticated', 'jane.doe.private@test.local', '{"provider":"google"}', '{}', now(), now());
select pg_temp.check('signup: the username never comes from the email', (select handle like 'being%' from public.profiles where id = '5f000000-0000-4000-8000-000000000009'));

-- ── rooms ──
insert into public.communities (id, slug, name, owner_id) values ('5f200000-0000-4000-8000-000000000001', 'sky-watch', 'Sky Watch', '5f000000-0000-4000-8000-000000000001') on conflict do nothing;
insert into public.wire_items (id, url, title, source, topic, published_at) values ('5f300000-0000-4000-8000-000000000001', 'https://example.org/launch-core', 'A space story', 'Test', 'space', now());
insert into public.guide_shares (ref, transmission_id) values ('wire:5f300000-0000-4000-8000-000000000001', '5f100000-0000-4000-8000-000000000001');
select pg_temp.check('rooms: a space story lands in Sky Watch',
  (select c.slug = 'sky-watch' from public.transmissions t join public.communities c on c.id = t.community_id where t.id = '5f100000-0000-4000-8000-000000000001'));

-- ── feed paging ──
select pg_temp.as_user('5f000000-0000-4000-8000-000000000002');
select pg_temp.check('feed: the next page carries the time of the first', (select (j -> 'next') is null or (j -> 'next') = 'null' or (j -> 'next') ? 'before' from (select public.get_feed('best', 1) j) x));
select pg_temp.check('feed: page two answers', (select jsonb_typeof(public.get_feed('best', 1, now(), null, 1) -> 'items') = 'array'));
-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'launch core tests failed'; end if; end $$;
rollback;
