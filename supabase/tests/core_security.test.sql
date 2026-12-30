-- Core security & integrity tests. Run against a NON-PRODUCTION database:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/core_security.test.sql
-- Everything runs in one transaction and is rolled back.
begin;
set client_min_messages = notice;

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;

create function pg_temp.as_user(_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  if _uid is null then
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    perform set_config('role', 'anon', true);
  else
    perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
    perform set_config('role', 'authenticated', true);
  end if;
end $$;
create function pg_temp.as_admin() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '{}', true); end $$;
create function pg_temp.check(_name text, _ok boolean, _detail text default null) returns void language plpgsql as $$
begin insert into t_results values (_name, coalesce(_ok, false), _detail); end $$;
-- Runs SQL that must fail; records PASS when it raises an error matching _pattern.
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
create function pg_temp.count_of(_sql text) returns bigint language plpgsql as $$
declare n bigint; begin execute 'select count(*) from (' || _sql || ') x' into n; return n; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures (as postgres) ───────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
 ('00000000-0000-0000-0000-000000000000','10000000-0000-4000-8000-000000000001','authenticated','authenticated','t_author@x.test','',now(),'{"provider":"email"}','{"handle":"t_author"}',now(),now()),
 ('00000000-0000-0000-0000-000000000000','10000000-0000-4000-8000-000000000002','authenticated','authenticated','t_follower@x.test','',now(),'{"provider":"email"}','{"handle":"t_follower"}',now(),now()),
 ('00000000-0000-0000-0000-000000000000','10000000-0000-4000-8000-000000000003','authenticated','authenticated','t_stranger@x.test','',now(),'{"provider":"email"}','{"handle":"t_stranger"}',now(),now()),
 ('00000000-0000-0000-0000-000000000000','10000000-0000-4000-8000-000000000004','authenticated','authenticated','t_evil@x.test','',now(),'{"provider":"email"}','{"handle":"Ad Min!!"}',now(),now());
update public.profiles set onboarding_complete = true where id::text like '10000000-0000-4000-8000-00000000000%';
insert into public.follows (follower_id, following_id) values ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001');
insert into public.transmissions (id, author_id, content, visibility) values
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','public hello','public'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','followers secret','followers');
insert into public.transmissions (id, author_id, content, parent_id) values
 ('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','reply under secret','20000000-0000-4000-8000-000000000002');

-- signup sanitising
select pg_temp.check('signup: handle sanitised and reserved words avoided',
  (select handle from public.profiles where id = '10000000-0000-4000-8000-000000000004') ~ '^[a-z0-9_]{3,20}$'
  and (select handle from public.profiles where id = '10000000-0000-4000-8000-000000000004') <> 'admin',
  (select handle from public.profiles where id = '10000000-0000-4000-8000-000000000004'));
select pg_temp.check('reply inherits followers-only audience',
  (select visibility from public.transmissions where id = '20000000-0000-4000-8000-000000000003') = 'followers');
select pg_temp.check('reply_count maintained', (select reply_count from public.transmissions where id = '20000000-0000-4000-8000-000000000002') = 1);
select pg_temp.check('follower counters maintained', (select followers_count from public.profiles where id = '10000000-0000-4000-8000-000000000001') = 1);

-- ── visibility ───────────────────────────────────────────────────────
select pg_temp.as_user(null);
select pg_temp.check('anon sees public post', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000001'$$) = 1);
select pg_temp.check('anon cannot see followers-only post', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000002'$$) = 0);
select pg_temp.check('anon cannot see reply under followers-only post', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000003'$$) = 0);
select pg_temp.check('anon get_thread on followers-only post returns null', (select public.get_thread('20000000-0000-4000-8000-000000000002') -> 'post') = 'null'::jsonb);
select pg_temp.must_fail('anon cannot read private profile columns', $$select starseeds_balance from public.profiles limit 1$$, 'permission denied');
select pg_temp.must_fail('anon cannot write', $$insert into public.transmissions (author_id, content) values ('10000000-0000-4000-8000-000000000001','x')$$, 'permission denied|row-level security');

select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.check('stranger cannot see followers-only post', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000002'$$) = 0);
select pg_temp.must_fail('stranger cannot reply to a post they cannot see', $$insert into public.transmissions (author_id, content, parent_id) values ('10000000-0000-4000-8000-000000000003','hi','20000000-0000-4000-8000-000000000002')$$, 'not found');
select pg_temp.must_fail('stranger cannot react to a post they cannot see', $$insert into public.reactions (user_id, transmission_id, type) values ('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002','resonate')$$, 'not found');

select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select pg_temp.check('follower sees followers-only post', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000002'$$) = 1);

-- ── integrity of writes ──────────────────────────────────────────────
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('cannot impersonate another author', $$insert into public.transmissions (author_id, content) values ('10000000-0000-4000-8000-000000000001','forged')$$, 'row-level security|author must be');
select pg_temp.must_fail('cannot set created_at on insert', $$insert into public.transmissions (author_id, content, created_at) values ('10000000-0000-4000-8000-000000000003','x', now() + interval '1 year')$$, 'permission denied');
select pg_temp.must_fail('cannot set counters on insert', $$insert into public.transmissions (author_id, content, resonate_count) values ('10000000-0000-4000-8000-000000000003','x', 999999)$$, 'permission denied');
select pg_temp.as_user('10000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('author cannot rewrite own counters', $$update public.transmissions set resonate_count = 999999 where id = '20000000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.must_fail('author cannot change author_id', $$update public.transmissions set author_id = '10000000-0000-4000-8000-000000000003' where id = '20000000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.must_fail('user cannot grant self admin', $$update public.profiles set is_admin = true where id = '10000000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.must_fail('user cannot mint Starseeds', $$update public.profiles set starseeds_balance = 1000000 where id = '10000000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.must_fail('user cannot set own rank', $$update public.profiles set rank = 6 where id = '10000000-0000-4000-8000-000000000001'$$, 'permission denied');
select pg_temp.must_fail('user cannot self-award badges', $$insert into public.user_badges (user_id, badge_id) select '10000000-0000-4000-8000-000000000001', id from public.badges limit 1$$, 'permission denied|row-level security');
select pg_temp.must_fail('user cannot forge purchases', $$insert into public.purchases (user_id, item_id) select '10000000-0000-4000-8000-000000000001', id from public.shop_items limit 1$$, 'permission denied|row-level security');
select pg_temp.must_fail('user cannot forge notifications', $$insert into public.notifications (user_id, type, payload) values ('10000000-0000-4000-8000-000000000003','system','{"handle":"t_author"}')$$, 'permission denied|row-level security');
-- RLS filters another being's row out of the UPDATE (0 rows affected); verify it is unchanged.
update public.transmissions set content = 'hacked' where id = '20000000-0000-4000-8000-000000000003';
select pg_temp.as_admin();
select pg_temp.check('other being''s post unchanged', (select content from public.transmissions where id = '20000000-0000-4000-8000-000000000003') = 'reply under secret');

-- reactions
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select public.toggle_reaction('20000000-0000-4000-8000-000000000001', 'resonate', 'ignite', true);
select public.toggle_reaction('20000000-0000-4000-8000-000000000001', 'resonate', 'ignite', true);
select public.toggle_reaction('20000000-0000-4000-8000-000000000001', 'codex', null, true);
select pg_temp.as_admin();
select pg_temp.check('resonate counted once despite double call', (select resonate_count from public.transmissions where id = '20000000-0000-4000-8000-000000000001') = 1);
select pg_temp.check('reaction notification created once', (select count(*) from public.notifications where user_id = '10000000-0000-4000-8000-000000000001' and type = 'reaction') = 1);
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.check('codex (bookmark) of another being is private', pg_temp.count_of($$select 1 from public.reactions where type = 'codex' and user_id = '10000000-0000-4000-8000-000000000002'$$) = 0);
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select public.toggle_reaction('20000000-0000-4000-8000-000000000001', 'dissonance', null, true);
select pg_temp.as_admin();
select pg_temp.check('dissonance replaces resonate', (select resonate_count from public.transmissions where id = '20000000-0000-4000-8000-000000000001') = 0);

-- follows & blocks
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('self follow rejected', $$insert into public.follows (follower_id, following_id) values ('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003')$$, 'check|violates');
select pg_temp.as_user('10000000-0000-4000-8000-000000000001');
select public.set_block('10000000-0000-4000-8000-000000000003', true);
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('blocked being cannot follow', $$insert into public.follows (follower_id, following_id) values ('10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001')$$, 'cannot follow');
select pg_temp.check('blocked being cannot see blocker''s public posts', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000001'$$) = 0);
select pg_temp.must_fail('blocked being cannot open a DM', $$select public.start_conversation('10000000-0000-4000-8000-000000000001')$$, 'cannot message');

-- search respects show_in_search (privacy_settings is owner-only under RLS)
select pg_temp.as_admin();
insert into public.privacy_settings (user_id, show_in_search) values ('10000000-0000-4000-8000-000000000003', false) on conflict (user_id) do update set show_in_search = false;
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select pg_temp.check('search hides beings who opted out', not exists (select 1 from jsonb_array_elements(public.search('t_stranger','beings',20)->'beings') b where b->>'handle' = 't_stranger'));

-- protected accounts
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
insert into public.privacy_settings (user_id, protected_account) values ('10000000-0000-4000-8000-000000000002', true);
insert into public.transmissions (id, author_id, content) values ('20000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000002','protected public post');
select pg_temp.as_user(null);
select pg_temp.check('protected account posts hidden from anon', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000009'$$) = 0);
select pg_temp.as_user('10000000-0000-4000-8000-000000000001');
select pg_temp.check('follow of protected account becomes a request', (public.follow_user('10000000-0000-4000-8000-000000000002') ->> 'state') = 'requested');

-- communities
select pg_temp.as_admin();
insert into public.communities (id, slug, name, visibility, owner_id) values ('30000000-0000-4000-8000-000000000001','t-private','Private test','private','10000000-0000-4000-8000-000000000001');
insert into public.community_members (community_id, user_id, role) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner') on conflict do nothing;
insert into public.transmissions (id, author_id, content, community_id) values ('20000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','members only','30000000-0000-4000-8000-000000000001');
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select pg_temp.check('private community post hidden from non-member', pg_temp.count_of($$select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000010'$$) = 0);
select pg_temp.must_fail('cannot self-join a private community', $$insert into public.community_members (community_id, user_id) values ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002')$$, 'requires approval');
select pg_temp.as_admin();
insert into public.communities (id, slug, name, visibility, owner_id) values ('30000000-0000-4000-8000-000000000002','t-public','Public test','public','10000000-0000-4000-8000-000000000001');
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
insert into public.community_members (community_id, user_id) values ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002');
select pg_temp.as_admin();
select pg_temp.check('self-join is always role=member (no escalation)', (select role from public.community_members where community_id = '30000000-0000-4000-8000-000000000002' and user_id = '10000000-0000-4000-8000-000000000002') = 'member');

-- reports & moderation
select pg_temp.as_user('10000000-0000-4000-8000-000000000002');
select public.report_content('transmission', '20000000-0000-4000-8000-000000000001', 'spam', 'test');
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
select pg_temp.check('cannot read other beings'' reports', pg_temp.count_of($$select 1 from public.reports where reporter_id = '10000000-0000-4000-8000-000000000002'$$) = 0);
select pg_temp.must_fail('unknown report reason rejected', $$select public.report_content('transmission', '20000000-0000-4000-8000-000000000001', 'because', null)$$, 'unknown report reason');

-- deletion integrity
select pg_temp.as_user('10000000-0000-4000-8000-000000000001');
select pg_temp.check('delete with replies → tombstone', (public.delete_transmission('20000000-0000-4000-8000-000000000002') ->> 'result') = 'tombstoned');
select pg_temp.as_admin();
select pg_temp.check('reply survives tombstoned parent', exists (select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000003'));
select pg_temp.must_fail('audit log is append-only', $$insert into public.admin_audit_log (action) values ('x'); update public.admin_audit_log set action = 'y'$$, 'append-only');
delete from auth.users where id = '10000000-0000-4000-8000-000000000001';
select pg_temp.check('account deletion keeps others'' replies (parent tombstoned, author cleared)',
  exists (select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000003')
  and (select author_id is null and deleted_at is not null from public.transmissions where id = '20000000-0000-4000-8000-000000000002'));
select pg_temp.check('account deletion removes the being''s other posts', not exists (select 1 from public.transmissions where id = '20000000-0000-4000-8000-000000000001'));
select pg_temp.check('community passed to a remaining member', (select owner_id from public.communities where id = '30000000-0000-4000-8000-000000000002') = '10000000-0000-4000-8000-000000000002');

-- self-service deletion through the RPC (writes an audit row first, then deletes the auth user)
select pg_temp.as_user('10000000-0000-4000-8000-000000000004');
select pg_temp.check('delete_my_account succeeds (audit row does not block the cascade)',
  (public.delete_my_account((select handle from public.profiles where id = '10000000-0000-4000-8000-000000000004')) ->> 'deleted')::boolean);
select pg_temp.as_admin();
select pg_temp.check('deleted account is gone and its audit row is kept', not exists (select 1 from auth.users where id = '10000000-0000-4000-8000-000000000004')
  and exists (select 1 from public.admin_audit_log where action = 'self_delete_account' and actor_id is null));

-- rate limit
select pg_temp.as_admin();
update public.app_settings set value = '3' where key = 'limits.posts_per_hour';
select pg_temp.as_user('10000000-0000-4000-8000-000000000003');
insert into public.transmissions (author_id, content) values ('10000000-0000-4000-8000-000000000003','one'),('10000000-0000-4000-8000-000000000003','two'),('10000000-0000-4000-8000-000000000003','three');
select pg_temp.must_fail('post rate limit enforced', $$insert into public.transmissions (author_id, content) values ('10000000-0000-4000-8000-000000000003','four')$$, 'rate_limited');

-- automation compatibility: trusted writers keep explicit timestamps, but nobody can write in likes that did not happen
select pg_temp.as_admin();
insert into public.transmissions (id, author_id, content, created_at, resonate_count)
select '20000000-0000-4000-8000-000000000020', id, 'automation style row', now() - interval '5 hours', 1234 from public.profiles where is_demo limit 1;
select pg_temp.check('automation insert keeps created_at and starts with no likes',
  (select resonate_count = 0 and created_at < now() - interval '4 hours' and inserted_at >= now() - interval '1 minute' from public.transmissions where id = '20000000-0000-4000-8000-000000000020'));

-- ── report ───────────────────────────────────────────────────────────
select pg_temp.as_admin();
do $$
declare r record; fails int := 0; total int := 0;
begin
  for r in select * from t_results loop
    total := total + 1;
    if r.ok then raise notice 'PASS  %', r.name; else fails := fails + 1; raise notice 'FAIL  % — %', r.name, r.detail; end if;
  end loop;
  raise notice '%/% passed', total - fails, total;
  if fails > 0 then raise exception '% security test(s) failed', fails; end if;
end $$;
rollback;
