-- Regression tests for the December 2026 security sweep (migration 20261224160000).
-- Every check here was an open hole before that migration.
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
select '00000000-0000-0000-0000-000000000000', ('5e000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'sec_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'sec_' || h)::jsonb, now(), now()
  from (values (1, 'ann'), (2, 'ben'), (3, 'cy'), (4, 'dan'), (5, 'fay'), (6, 'stella')) v(n, h);
update public.profiles set onboarding_complete = true, created_at = now() - interval '30 days' where id::text like '5e000000-0000-4000-8000-%';
update public.profiles set created_at = now() where id = '5e000000-0000-4000-8000-000000000005';
update public.profiles set account_status = 'banned' where id = '5e000000-0000-4000-8000-000000000004';
insert into public.user_roles (user_id, role) values ('5e000000-0000-4000-8000-000000000006', 'admin');
insert into public.follows (follower_id, following_id) values ('5e000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001');
insert into public.app_settings (key, value, is_public) values ('media.public_origin', '"http://127.0.0.1:54321"', false) on conflict (key) do update set value = excluded.value;
insert into storage.objects (bucket_id, name) values
  ('post-media', '5e000000-0000-4000-8000-000000000001/a.jpg'), ('post-media', '5e000000-0000-4000-8000-000000000002/b.jpg'),
  ('profile-images', '5e000000-0000-4000-8000-000000000001/me.jpg');
create function pg_temp.url(_bucket text, _name text) returns text language sql as $$
  select 'http://127.0.0.1:54321/storage/v1/object/public/' || _bucket || '/5e000000-0000-4000-8000-00000000000' || _name $$;
grant execute on function pg_temp.url(text, text) to anon, authenticated;

-- ── 1. poll votes ───────────────────────────────────────────────────────
select pg_temp.as_user('5e000000-0000-4000-8000-000000000001');
select public.create_transmission('5e100000-0000-4000-8000-000000000001', 'poll one', _poll_options => array['x', 'y'], _poll_closes_at => now() + interval '1 day');
select public.create_transmission('5e100000-0000-4000-8000-000000000002', 'poll two', _poll_options => array['p', 'q'], _poll_closes_at => now() + interval '1 day');
select pg_temp.as_owner();
create temp table po as select t.content, p.id as poll_id, (select min(o.id::text)::uuid from public.poll_options o where o.poll_id = p.id) as option_id
  from public.polls p join public.transmissions t on t.id = p.transmission_id where t.author_id = '5e000000-0000-4000-8000-000000000001';
grant select on po to authenticated;
select pg_temp.as_user('5e000000-0000-4000-8000-000000000002');
insert into public.poll_votes (poll_id, option_id, user_id) select poll_id, option_id, '5e000000-0000-4000-8000-000000000002' from po where content = 'poll one';
select pg_temp.must_fail('poll: a second vote for the same option through another poll''s id is refused',
  $$insert into public.poll_votes (poll_id, option_id, user_id) select (select poll_id from po where content = 'poll two'), (select option_id from po where content = 'poll one'), '5e000000-0000-4000-8000-000000000002'$$, 'row-level security');
select pg_temp.as_owner();
select pg_temp.check('poll: a normal vote still counts once', (select count(*) = 1 from public.poll_votes where user_id = '5e000000-0000-4000-8000-000000000002'));
select pg_temp.must_fail('poll: the table itself binds option and poll, for every writer',
  $$insert into public.poll_votes (poll_id, option_id, user_id) select (select poll_id from po where content = 'poll two'), (select option_id from po where content = 'poll one'), '5e000000-0000-4000-8000-000000000003'$$, 'foreign key');

-- ── 2. media ────────────────────────────────────────────────────────────
insert into public.transmissions (id, author_id, content, media_urls) values
  ('5e100000-0000-4000-8000-000000000003', '5e000000-0000-4000-8000-000000000001', 'older post with outside media', array['https://images-assets.nasa.gov/a.jpg']);
select pg_temp.as_user('5e000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('media: a post cannot carry a picture from another site',
  $$insert into public.transmissions (author_id, content, media_urls) values ('5e000000-0000-4000-8000-000000000001', 'px', array['https://evil.example/pixel.png'])$$, 'uploaded to Alienbook');
select pg_temp.must_fail('media: a storage-looking path on another host is refused',
  $$insert into public.transmissions (author_id, content, media_urls) values ('5e000000-0000-4000-8000-000000000001', 'px', array['https://evil.example/storage/v1/object/public/post-media/5e000000-0000-4000-8000-000000000001/a.jpg'])$$, 'uploaded to Alienbook');
select pg_temp.must_fail('media: another being''s upload is refused',
  $$insert into public.transmissions (author_id, content, media_urls) values ('5e000000-0000-4000-8000-000000000001', 'px', array[pg_temp.url('post-media', '2/b.jpg')])$$, 'uploaded to Alienbook');
select pg_temp.must_fail('media: a file that does not exist is refused',
  $$insert into public.transmissions (author_id, content, media_urls) values ('5e000000-0000-4000-8000-000000000001', 'px', array[pg_temp.url('post-media', '1/missing.jpg')])$$, 'uploaded to Alienbook');
insert into public.transmissions (id, author_id, content, media_urls) values
  ('5e100000-0000-4000-8000-000000000004', '5e000000-0000-4000-8000-000000000001', 'own pictures', array[pg_temp.url('post-media', '1/a.jpg'), pg_temp.url('profile-images', '1/me.jpg')]);
select pg_temp.check('media: own uploads are accepted', exists (select 1 from public.transmissions where id = '5e100000-0000-4000-8000-000000000004'));
select pg_temp.must_fail('media: an edit cannot swap in a remote picture',
  $$update public.transmissions set media_urls = array['https://evil.example/pixel.png'] where id = '5e100000-0000-4000-8000-000000000004'$$, 'uploaded to Alienbook');
update public.transmissions set content = 'edited text', media_urls = array['https://images-assets.nasa.gov/a.jpg'] where id = '5e100000-0000-4000-8000-000000000003';
select pg_temp.check('media: editing the text keeps media the post already had', (select content = 'edited text' from public.transmissions where id = '5e100000-0000-4000-8000-000000000003'));
select pg_temp.must_fail('media: a profile picture cannot be remote', $$update public.profiles set avatar_url = 'https://evil.example/pixel.png' where id = '5e000000-0000-4000-8000-000000000001'$$, 'uploaded to Alienbook');
select pg_temp.must_fail('media: a profile cover cannot be remote', $$update public.profiles set banner_url = 'https://evil.example/pixel.png' where id = '5e000000-0000-4000-8000-000000000001'$$, 'uploaded to Alienbook');
update public.profiles set avatar_url = pg_temp.url('profile-images', '1/me.jpg') where id = '5e000000-0000-4000-8000-000000000001';
update public.profiles set avatar_url = null, bio = 'hello' where id = '5e000000-0000-4000-8000-000000000001';
select pg_temp.must_fail('media: an aura card cannot be remote',
  $$select public.save_my_avatar('starseed', '#A3FF12', '{}', '{}', 'https://evil.example/pixel.png')$$, 'uploaded to Alienbook');
select pg_temp.must_fail('media: a gathering cover cannot be remote',
  $$select public.create_gathering('Night watch', 'd', now() + interval '1 day', null, 'online', null, null, 'https://evil.example/p.png', null, null)$$, 'uploaded to Alienbook');
select pg_temp.check('media: a gathering without a cover still works',
  public.create_gathering('Night watch', 'd', now() + interval '1 day', null, 'online', null, null, null, null, null) is not null);

-- ── 3. scheduled posts ──────────────────────────────────────────────────
select pg_temp.must_fail('schedule: remote media is refused',
  $$select public.schedule_transmission('px', array['https://evil.example/pixel.png'], null, null, 'public', null, now() + interval '5 minutes')$$, 'uploaded to Alienbook');
select pg_temp.must_fail('schedule: an over-long post is refused',
  $$select public.schedule_transmission(repeat('z', 4000), null, null, null, 'public', null, now() + interval '5 minutes')$$, 'too long');
select public.schedule_transmission('scheduled hello', array[pg_temp.url('post-media', '1/a.jpg')], array['alt'], null, 'public', null, now() + interval '5 minutes');
select pg_temp.as_owner();
insert into public.communities (id, slug, name, owner_id, visibility) values ('5e200000-0000-4000-8000-000000000001', 'sec-room', 'Sec Room', '5e000000-0000-4000-8000-000000000001', 'public');
insert into public.community_members (community_id, user_id) values ('5e200000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000002') on conflict do nothing;
select pg_temp.as_user('5e000000-0000-4000-8000-000000000002');
select public.schedule_transmission('from a being banned later', null, null, 'StarMessage', 'public', '5e200000-0000-4000-8000-000000000001', now() + interval '5 minutes');
select pg_temp.as_owner();
insert into public.community_bans (community_id, user_id, banned_by) values ('5e200000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001');
insert into public.scheduled_transmissions (author_id, content, publish_at) values ('5e000000-0000-4000-8000-000000000003', repeat('z', 3000), now());   -- stored before the length check existed
update public.scheduled_transmissions set publish_at = now() - interval '1 minute' where author_id::text like '5e000000-%';
select private.publish_scheduled();
select pg_temp.check('schedule: the publisher leaves no role or token behind', current_user = 'postgres' and coalesce(auth.uid()::text, '') = '');
select pg_temp.check('schedule: a post without a chosen frequency is published, as its author',
  (select s.status = 'published' and t.author_id = s.author_id and t.frequency_tag = 'StarMessage' and t.media_alt = array['alt'] and t.post_type = 'image'
     from public.scheduled_transmissions s left join public.transmissions t on t.id = s.transmission_id where s.content = 'scheduled hello'),
  (select status || coalesce(': ' || error, '') from public.scheduled_transmissions where content = 'scheduled hello'));
select pg_temp.check('schedule: a being banned from the community in the meantime is not published there',
  (select status = 'failed' and error ~ 'banned' from public.scheduled_transmissions where content = 'from a being banned later'),
  (select status || coalesce(': ' || error, '') from public.scheduled_transmissions where content = 'from a being banned later'));
select pg_temp.check('schedule: the length limit applies at publishing time',
  (select status = 'failed' and error ~ 'too long' from public.scheduled_transmissions where author_id = '5e000000-0000-4000-8000-000000000003'));

-- ── 4. Cosmic Notes ─────────────────────────────────────────────────────
insert into public.transmissions (id, author_id, content, visibility) values ('5e100000-0000-4000-8000-000000000005', '5e000000-0000-4000-8000-000000000001', 'followers only', 'followers');
insert into public.cosmic_notes (id, transmission_id, author_id, kind, body) values
  ('5e300000-0000-4000-8000-000000000001', '5e100000-0000-4000-8000-000000000005', '5e000000-0000-4000-8000-000000000001', 'context', 'a note on a followers-only post'),
  ('5e300000-0000-4000-8000-000000000002', '5e100000-0000-4000-8000-000000000004', '5e000000-0000-4000-8000-000000000001', 'context', 'a note on a public post');
select pg_temp.as_user('5e000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('notes: rating cannot reveal a note on a post the rater cannot see', $$select public.rate_cosmic_note('5e300000-0000-4000-8000-000000000001', true)$$, 'note not found');
select pg_temp.check('notes: an established being''s rating counts', (public.rate_cosmic_note('5e300000-0000-4000-8000-000000000002', true) ->> 'helpful') = '1');
select pg_temp.as_user('5e000000-0000-4000-8000-000000000005');
select pg_temp.check('notes: a fresh account can rate but does not move the count',
  (select j ->> 'helpful' = '1' and j ->> 'my_rating' = 'true' from (select public.rate_cosmic_note('5e300000-0000-4000-8000-000000000002', true) j) x));

-- ── 5. suspended accounts, quotas, uploads ──────────────────────────────
select pg_temp.check('ai: an unknown kind is refused', not public.bump_ai_usage('free text', 50));
select pg_temp.check('ai: an active being keeps the quota', public.bump_ai_usage('ali', 50));
select pg_temp.check('learning: an active being still earns points', (public.record_learning('atlas:sec-test', 'quiz', 3) ->> 'awarded') = '6');
insert into storage.objects (bucket_id, name) values ('post-media', '5e000000-0000-4000-8000-000000000005/ok.jpg');
select pg_temp.must_fail('upload: only into the own folder', $$insert into storage.objects (bucket_id, name) values ('post-media', '5e000000-0000-4000-8000-000000000001/x.jpg')$$, 'row-level security');
select pg_temp.as_user('5e000000-0000-4000-8000-000000000004');
select pg_temp.check('ai: a banned being gets no quota', not public.bump_ai_usage('ali', 50));
select pg_temp.must_fail('learning: a banned being earns nothing', $$select public.record_learning('atlas:sec-test', 'quiz', 3)$$, 'not active');
select pg_temp.must_fail('upload: a banned being cannot upload posts media', $$insert into storage.objects (bucket_id, name) values ('post-media', '5e000000-0000-4000-8000-000000000004/x.jpg')$$, 'row-level security');
select pg_temp.must_fail('upload: a banned being cannot upload profile images', $$insert into storage.objects (bucket_id, name) values ('profile-images', '5e000000-0000-4000-8000-000000000004/x.jpg')$$, 'row-level security');
select pg_temp.as_owner();
update public.app_settings set value = '1' where key = 'limits.uploads_per_day';
select pg_temp.as_user('5e000000-0000-4000-8000-000000000005');
select pg_temp.must_fail('upload: the daily cap holds', $$insert into storage.objects (bucket_id, name) values ('post-media', '5e000000-0000-4000-8000-000000000005/second.jpg')$$, 'row-level security');

-- ── 6. staff lookups ────────────────────────────────────────────────────
select pg_temp.check('staff: a being cannot look up another being''s role',
  not public.has_role('5e000000-0000-4000-8000-000000000006', 'admin') and not public.is_admin('5e000000-0000-4000-8000-000000000006'));
select pg_temp.as_user('5e000000-0000-4000-8000-000000000006');
select pg_temp.check('staff: the own role still answers', public.has_role('5e000000-0000-4000-8000-000000000006', 'admin'));

-- ── 7. scheduler secret ─────────────────────────────────────────────────
select pg_temp.must_fail('cron: a being cannot test secrets', $$select public.check_cron_secret('guess')$$, 'permission denied');
select pg_temp.must_fail('cron: a being cannot read the headers', $$select private.cron_headers()$$, 'permission denied');
select pg_temp.as_owner();
select pg_temp.check('cron: only the real secret passes',
  public.check_cron_secret(private.cron_headers() ->> 'x-cron-secret') and not public.check_cron_secret('guess') and not public.check_cron_secret('') and not public.check_cron_secret(null));
select pg_temp.check('cron: every job that calls a scheduler-only function sends the secret',
  not exists (select 1 from cron.job where command ~ '/functions/v1/(brief-writer|cosmos-ingest|wire|bootstrap-art|kit-covers)' and command !~ 'private\.cron_headers\(\)'));

-- ── 8. privileges ───────────────────────────────────────────────────────
create table public.sec_sweep_new_table (id int);
select pg_temp.check('grants: a new table gives the API roles no write privilege',
  not (has_table_privilege('anon', 'public.sec_sweep_new_table', 'INSERT,UPDATE,DELETE,TRUNCATE') or has_table_privilege('authenticated', 'public.sec_sweep_new_table', 'INSERT,UPDATE,DELETE,TRUNCATE')));
drop table public.sec_sweep_new_table;
select pg_temp.check('grants: every table-level write privilege has a policy that uses it',
  not exists (select 1 from pg_class c, unnest(array['INSERT', 'UPDATE', 'DELETE']) k(p)
               where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and has_table_privilege('authenticated', c.oid, k.p)
                 and not exists (select 1 from pg_policies x where x.schemaname = 'public' and x.tablename = c.relname and x.cmd in (k.p, 'ALL'))));
select pg_temp.check('grants: the browser cannot insert or delete profiles',
  not has_table_privilege('authenticated', 'public.profiles', 'INSERT,DELETE') and not has_any_column_privilege('authenticated', 'public.profiles', 'INSERT'));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'security sweep tests failed'; end if; end $$;
rollback;
