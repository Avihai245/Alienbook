-- Ali as an agent (migration 20261230120000): quotas by tier, what a browser cannot write, and @ali in public.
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



-- ── fixtures: 1 ann (free) · 2 ben (premium) · 3 cy (lapsed) ─────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('a5000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'ag' || n || '@t.local', '', now(),
       '{"provider":"email"}', jsonb_build_object('handle', 'ag_' || n), now() - interval '30 days', now() from generate_series(1, 3) n;
update public.profiles set onboarding_complete = true, created_at = now() - interval '30 days' where id::text like 'a5000000%';
update public.app_settings set value = 'true' where key = 'features.ali';
create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('a5000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.p(n int) returns uuid language sql immutable as $$ select ('a5000000-0000-4000-9000-0000000000' || lpad(n::text, 2, '0'))::uuid $$;
grant execute on all functions in schema pg_temp to anon, authenticated;
insert into public.memberships (user_id, tier, status, current_period_end) values
  (pg_temp.u(2), 'premium', 'active', now() + interval '20 days'), (pg_temp.u(3), 'plus', 'active', now() - interval '4 days');

-- ── tiers and quotas ────────────────────────────────────────────────────
select pg_temp.check('tier: none for a free member', private.member_tier(pg_temp.u(1)) is null);
select pg_temp.check('tier: premium', private.member_tier(pg_temp.u(2)) = 'premium');
select pg_temp.check('tier: gone after the grace days', private.member_tier(pg_temp.u(3)) is null);
update public.memberships set current_period_end = now() - interval '1 day', status = 'past_due' where user_id = pg_temp.u(3);
select pg_temp.check('tier: a late renewal keeps it', private.member_tier(pg_temp.u(3)) = 'plus');
update public.memberships set status = 'canceled' where user_id = pg_temp.u(3);
select pg_temp.check('tier: gone when cancelled', private.member_tier(pg_temp.u(3)) is null);
select pg_temp.check('quota: first free request', (public.ali_spend(pg_temp.u(1)) ->> 'ok')::boolean);
select pg_temp.check('quota: second free request', (public.ali_spend(pg_temp.u(1)) ->> 'ok')::boolean);
select pg_temp.check('quota: third is refused', not (public.ali_spend(pg_temp.u(1)) ->> 'ok')::boolean);
select public.ali_refund(pg_temp.u(1));
select pg_temp.check('quota: a refund gives exactly one back', (public.ali_spend(pg_temp.u(1)) ->> 'ok')::boolean and not (public.ali_spend(pg_temp.u(1)) ->> 'ok')::boolean);
select pg_temp.check('quota: premium has 30', (public.ali_spend(pg_temp.u(2)) ->> 'limit')::int = 30);
select pg_temp.check('quota: one picture a day for free', (public.ali_spend(pg_temp.u(1), 'images') ->> 'ok')::boolean and not (public.ali_spend(pg_temp.u(1), 'images') ->> 'ok')::boolean);
select pg_temp.check('quota: unknown kind refused', not (public.ali_spend(pg_temp.u(2), 'x') ->> 'ok')::boolean);
select pg_temp.as_user(pg_temp.u(1));
select pg_temp.check('quota: own view', public.ali_quota() ->> 'left' = '0' and public.ali_quota() ->> 'limit' = '2');
select pg_temp.must_fail('quota: a member cannot refund', format('select public.ali_refund(%L)', pg_temp.u(1)), 'permission denied');
select pg_temp.must_fail('quota: a member cannot spend for others', format('select public.ali_spend(%L)', pg_temp.u(2)), 'permission denied');
select pg_temp.must_fail('memberships: a member cannot buy by insert', format('insert into public.memberships (user_id, tier, status) values (%L, ''premium'', ''active'')', pg_temp.u(1)), 'permission denied');
select pg_temp.check('memberships: only the own row is visible', (select count(*) from public.memberships) = 0);
select pg_temp.must_fail('mentions: the queue is closed', 'select public.ali_claim_mentions(1)', 'permission denied');
insert into public.oracle_messages (user_id, role, content, extras) values (pg_temp.u(1), 'oracle', 'forged', '{"actions":[]}');
select pg_temp.check('answers: a browser cannot forge one', (select role = 'user' and extras is null from public.oracle_messages where content = 'forged'));

-- ── @ali ────────────────────────────────────────────────────────────────
select pg_temp.as_user(pg_temp.u(2));
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(1), 'content', 'Is this real? @ali')), '{}');
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(2), 'content', 'mail me at x@ali.com or ask @alina')), '{}');
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(3), 'content', 'friends only @ali')), '{"visibility":"followers"}');
select public.publish_posts(jsonb_build_array(jsonb_build_object('id', pg_temp.p(4), 'content', 'quiet thread')), '{}');
select pg_temp.as_user(pg_temp.u(1));
select public.create_transmission(pg_temp.p(5), 'and what about this @ali', _parent_id => pg_temp.p(4));
select pg_temp.as_owner();
select pg_temp.check('@ali: public mentions queue, others do not', (select array_agg(transmission_id order by transmission_id) from private.ali_mentions) = array[pg_temp.p(1), pg_temp.p(5)]);
create temp table t_claim as select public.ali_claim_mentions(5) as j;
select pg_temp.check('@ali: only an asker with requests left is handed out', (select jsonb_array_length(j) = 1 and j -> 0 ->> 'id' = pg_temp.p(1)::text from t_claim), (select j::text from t_claim));
select pg_temp.check('@ali: the other asker gets a notice', exists (select 1 from public.notifications where user_id = pg_temp.u(1) and payload ->> 'event' = 'ali_limit'));
select pg_temp.check('@ali: a claimed mention is not handed out twice', public.ali_claim_mentions(5) = '[]');
select public.ali_answer_mention(pg_temp.p(1), 'An answer');
select pg_temp.check('@ali: answers in the thread', exists (select 1 from public.transmissions where author_id = 'a11a11a1-1a11-4a11-8a11-a11a11a11a11' and parent_id = pg_temp.p(1) and content = 'An answer'));
select pg_temp.check('@ali: answers once', public.ali_answer_mention(pg_temp.p(1), 'Again') is null);
select pg_temp.as_user(pg_temp.u(2));
select public.set_reply_scope(pg_temp.p(4), 'nobody');
select pg_temp.as_owner();
insert into public.transmissions (id, author_id, parent_id, content) values (pg_temp.p(6), pg_temp.u(3), pg_temp.p(4), 'sneaky @ali');
select pg_temp.check('@ali: stays out of a thread with limited replies', not exists (select 1 from private.ali_mentions where transmission_id = pg_temp.p(6)));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'ali agent tests failed'; end if; end $$;
rollback;
