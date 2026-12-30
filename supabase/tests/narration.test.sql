-- Studio recordings (20261230150000): who may read, claim and pay for one.
-- NON-PRODUCTION databases only. One transaction, rolled back.
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/narration.test.sql
begin;
set client_min_messages = warning;
\o /dev/null
create temp table t_results (name text, ok boolean);
grant all on t_results to anon, authenticated;
create function pg_temp.check(_name text, _ok boolean) returns void language sql as $$ insert into t_results values (_name, coalesce(_ok, false)) $$;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', u::uuid, 'authenticated', 'authenticated', h || '@test.local', '', now(), '{"provider":"email"}', json_build_object('handle', h, 'display_name', h)::jsonb, now(), now()
  from (values ('a0000000-0000-4000-8000-0000000000f1', 'listener_a'), ('a0000000-0000-4000-8000-0000000000f2', 'listener_b')) x(u, h);
delete from public.lesson_audio;   -- today's real recordings would count against the budget
update public.app_settings set value = '1000' where key = 'limits.narration_chars_per_day';
update public.app_settings set value = '2' where key = 'limits.narrations_per_member_per_day';

create function pg_temp.claim(_key text, _hash text, _chars int, _uid text default null, _voice text default 'v1') returns text language sql as $$
  select public.narration_claim(_key, repeat(_hash, 64), _voice, _chars, case _uid when 'a' then 'a0000000-0000-4000-8000-0000000000f1'::uuid when 'b' then 'a0000000-0000-4000-8000-0000000000f2'::uuid end) $$;
create function pg_temp.finish(_key text, _hash text, _voice text default 'v1') returns void language sql as $$
  select public.narration_finish(_key, repeat(_hash, 64), _voice, 'https://x.test/' || _key || '.mp3', '[0, 1.5]', 60) $$;

select pg_temp.check('the first listener starts a recording', pg_temp.claim('wire:one', 'a', 400, 'a') = 'make');
select pg_temp.check('a second listener waits for it', pg_temp.claim('wire:one', 'a', 400, 'b') = 'making');
set local role anon;
select pg_temp.check('an unfinished recording is not visible', (select count(lesson_key) from public.lesson_audio where lesson_key = 'wire:one') = 0);
reset role;
select pg_temp.finish('wire:one', 'a');
select pg_temp.check('a finished recording is not made again', pg_temp.claim('wire:one', 'a', 400, 'b') = 'ready');
select pg_temp.check('a new voice does not spend a member''s budget', pg_temp.claim('wire:one', 'a', 400, 'b', 'v2') = 'ready');
set local role anon;
select pg_temp.check('everyone can play a finished recording', (select audio_url from public.lesson_audio where lesson_key = 'wire:one') like 'https://%');
do $$ begin perform requested_by from public.lesson_audio; perform pg_temp.check('who asked stays private', false);
exception when insufficient_privilege then perform pg_temp.check('who asked stays private', true); end $$;
do $$ begin perform public.narration_claim('wire:x', repeat('a', 64), 'v', 1, null); perform pg_temp.check('visitors cannot claim', false);
exception when insufficient_privilege then perform pg_temp.check('visitors cannot claim', true); end $$;
reset role;
set local role authenticated;
do $$ begin perform public.narration_claim('wire:x', repeat('a', 64), 'v', 1, null); perform pg_temp.check('members cannot claim directly', false);
exception when insufficient_privilege then perform pg_temp.check('members cannot claim directly', true); end $$;
do $$ begin perform public.narration_finish('wire:one', repeat('a', 64), 'v', 'https://evil.test/a.mp3'); perform pg_temp.check('members cannot replace a recording', false);
exception when insufficient_privilege then perform pg_temp.check('members cannot replace a recording', true); end $$;
reset role;

select pg_temp.check('an edited text is recorded again', pg_temp.claim('wire:one', 'b', 400, 'a') = 'make');
select pg_temp.check('the old recording stays playable meanwhile', (select audio_url is not null and text_hash = repeat('a', 64) from public.lesson_audio where lesson_key = 'wire:one'));
select pg_temp.finish('wire:one', 'b');
select pg_temp.check('the daily budget holds', pg_temp.claim('wire:two', 'a', 700, 'b') = 'limit');
select pg_temp.check('a smaller one still fits', pg_temp.claim('wire:three', 'a', 300, 'a') = 'make');
select pg_temp.check('one member cannot use it all', pg_temp.claim('wire:four', 'a', 10, 'a') = 'limit');
select pg_temp.check('another member still can', pg_temp.claim('wire:four', 'a', 10, 'b') = 'make');
select public.narration_finish('wire:three', repeat('a', 64), 'v1');
select pg_temp.check('a failed recording costs nothing', (select status = 'failed' and chars = 0 from public.lesson_audio where lesson_key = 'wire:three'));
select pg_temp.check('nobody hammers a failing service', pg_temp.claim('wire:three', 'a', 300, 'b') = 'wait');
select pg_temp.check('staff can retry at once, without a budget', pg_temp.claim('wire:three', 'a', 9000) = 'make');
select pg_temp.check('staff recordings leave the members'' budget alone', pg_temp.claim('wire:five', 'a', 500, 'b') = 'make');
select pg_temp.finish('wire:three', 'a');
select pg_temp.check('staff can change the voice', pg_temp.claim('wire:three', 'a', 300, null, 'v2') = 'make');
update public.app_settings set value = '0' where key = 'limits.narration_chars_per_day';
select pg_temp.check('zero turns new recordings off', pg_temp.claim('wire:six', 'a', 10, 'b') = 'limit');
update public.lesson_audio set started_at = now() - interval '6 minutes' where lesson_key = 'wire:four';
select pg_temp.check('a recording that died can be made again', pg_temp.claim('wire:four', 'a', 10) = 'make');

do $$ declare bad text; n int; begin
  select string_agg(name, '; ') filter (where not ok), count(*) into bad, n from t_results;
  if bad is not null then raise exception 'FAIL narration: %', bad; end if;
  raise notice 'narration: % checks passed', n;
end $$;
rollback;
