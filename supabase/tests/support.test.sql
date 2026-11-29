-- Support desk tests (migration 20261130000300). LOCAL stack only:
--   psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/support.test.sql
-- One transaction, rolled back. Roles are simulated the way PostgREST does it.
-- Fixtures: alice (requester), bob (other being; later moderator, then analyst), dave (support agent), carol (super_admin).
\set QUIET on
\pset footer off
begin;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', h || '@test.local', '', now(),
       '{"provider":"email"}', json_build_object('handle', h, 'display_name', initcap(h) || ' Test')::jsonb, now(), now()
  from unnest(array['alice','bob','carol','dave']) h
 where not exists (select 1 from auth.users u where u.email = h || '@test.local');
update public.profiles set onboarding_complete = true, is_test = true where id in (select id from auth.users where email like '%@test.local');
insert into public.user_roles (user_id, role) select id, 'super_admin' from auth.users where email = 'carol@test.local' on conflict do nothing;

create temp table _t (at timestamptz not null default clock_timestamp(), label text not null, ok boolean not null, detail text);
grant select, insert on _t to public;
create temp table _ids as select split_part(email, '@', 1) as who, id from auth.users where email like '%@test.local';
grant select on _ids to public;
create temp table _v (k text primary key, v uuid);
grant select, insert, update on _v to public;

select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as alice2 from auth.users where email = 'alice@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as bob2 from auth.users where email = 'bob@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as dave2 from auth.users where email = 'dave@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal1"}', id) as dave1 from auth.users where email = 'dave@test.local' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as carol2 from auth.users where email = 'carol@test.local' \gset

-- ───────────── fixtures (as postgres) ─────────────
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
update public.app_settings set value = '5' where key = 'limits.support_tickets_per_day';
update public.app_settings set value = '14' where key = 'support.reopen_days';
delete from private.rate_events where kind in ('support_tickets', 'support_messages') and user_id in (select id from _ids);
delete from public.user_roles where user_id in (select id from _ids where who in ('alice','bob','dave'));
update public.profiles set is_admin = false where id in (select id from _ids where who in ('alice','bob','dave'));
insert into public.user_roles (user_id, role) select id, 'support' from _ids where who = 'dave';
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), i.id, 'support-test', 'totp', 'verified', now(), now() from _ids i
 where not exists (select 1 from auth.mfa_factors f where f.user_id = i.id and f.status = 'verified');
insert into private.staff_factor_approvals (factor_id, user_id)
select f.id, f.user_id from auth.mfa_factors f where f.user_id in (select id from _ids) and f.status = 'verified' on conflict do nothing;
-- Advertiser rule: a stand-in for the Business workstream's helper (the real one, if installed, is set
-- aside for the length of this transaction). alice is a member of business …b001 only.
do $$ begin
  if to_regprocedure('public.is_business_member(uuid)') is not null then
    alter function public.is_business_member(uuid) rename to is_business_member_real_;
  end if;
end $$;
create function public.is_business_member(_business uuid) returns boolean language sql stable as $$
  select _business = 'bbbbbbbb-0000-4000-8000-00000000b001'::uuid
     and (select auth.uid()) = (select id from auth.users where email = 'alice@test.local');
$$;
grant execute on function public.is_business_member(uuid) to authenticated;

-- ───────────── 0. definitions ─────────────
do $$
declare bad text;
begin
  select string_agg(p.proname, ', ') into bad from pg_proc p
   where p.pronamespace = 'public'::regnamespace and (p.proname like 'support\_%' or p.proname like 'admin\_support\_%')
     and (not p.prosecdef or not ('search_path=""' = any(coalesce(p.proconfig, '{}')))
          or has_function_privilege('anon', p.oid, 'execute') or not has_function_privilege('authenticated', p.oid, 'execute')
          or p.prosrc ~* 'public\.(messages|conversations|message_)');
  if bad is not null then raise exception 'definer/search_path/grants/DM access wrong: %', bad; end if;
  select string_agg(p.proname, ', ') into bad from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_support\_%'
     and coalesce(obj_description(p.oid, 'pg_proc'), '') not like 'admin-console:%';
  if bad is not null then raise exception 'missing admin-console comment: %', bad; end if;
  if exists (select 1 from pg_class c where c.relname in ('support_tickets','support_messages','support_macros') and c.relnamespace = 'public'::regnamespace
               and (not c.relrowsecurity or has_table_privilege('authenticated', c.oid, 'select') or has_table_privilege('anon', c.oid, 'select'))) then
    raise exception 'support tables must have RLS and no client privileges';
  end if;
  insert into _t (label, ok) values ('support RPCs are SECURITY DEFINER, search_path='''', anon revoked; tables RLS + no client grants', true);
exception when others then insert into _t (label, ok, detail) values ('support definitions and grants', false, sqlerrm);
end $$;

-- ───────────── 1. requester: create + validation ─────────────
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare j jsonb; tid uuid;
begin
  begin perform 1 from public.support_tickets limit 1; raise exception 'direct table read allowed';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.support_messages limit 1; raise exception 'direct message read allowed';
  exception when insufficient_privilege then null; end;
  begin perform public.support_create_ticket('nonsense', 'A subject', 'A body that is long enough'); raise exception 'bad category accepted';
  exception when sqlstate '22023' then null; end;
  begin perform public.support_create_ticket('bug', 'A subject', 'short'); raise exception 'short body accepted';
  exception when sqlstate '22023' then null; end;
  begin perform public.support_create_ticket('bug', 'A subject', 'A body that is long enough', '{"evil":"x"}'); raise exception 'unknown context key accepted';
  exception when sqlstate '22023' then null; end;
  begin perform public.support_create_ticket('bug', 'A subject', 'A body that is long enough', '{"page":"https://evil.example/x"}'); raise exception 'off-site page accepted';
  exception when sqlstate '22023' then null; end;
  j := public.support_create_ticket('bug', E'<script>alert(1)</script>Feed <b>does</b>\nnot load', 'The feed stays empty after I sign in.', '{"page":"/feed"}');
  tid := (j ->> 'id')::uuid;
  insert into _v values ('t1', tid);
  if j ->> 'subject' <> 'alert(1)Feed does not load' then raise exception 'subject not cleaned: %', j ->> 'subject'; end if;
  if j ->> 'status' <> 'open' then raise exception 'new ticket is not open'; end if;
  if j ?| array['priority','assignee','waiting_since','first_response_at','requester'] then raise exception 'staff-only fields leaked to requester: %', j; end if;
  begin perform public.support_rate_ticket(tid, 5); raise exception 'rating accepted on an open ticket';
  exception when sqlstate '22023' then null; end;
  insert into _t (label, ok) values ('requester: create validates category/body/context, strips tags from subject, hides staff fields; no direct table access', true);
exception when others then insert into _t (label, ok, detail) values ('requester: create + validation', false, sqlerrm);
end $$;

-- ───────────── 2. advertiser tickets need membership ─────────────
do $$
declare j jsonb;
begin
  begin perform public.support_create_ticket('billing_ads', 'Invoice question', 'Where do I find my invoice?', '{"business_id":"bbbbbbbb-0000-4000-8000-00000000b002"}');
    raise exception 'ticket accepted for a business the requester is not in';
  exception when insufficient_privilege then null; end;
  begin perform public.support_create_ticket('billing_ads', 'Invoice question', 'Where do I find my invoice?', '{"business_id":"not-a-uuid"}');
    raise exception 'malformed business id accepted';
  exception when insufficient_privilege then null; end;
  j := public.support_create_ticket('billing_ads', 'Invoice question', 'Where do I find my invoice?', '{"business_id":"bbbbbbbb-0000-4000-8000-00000000b001"}');
  insert into _v values ('t2', (j ->> 'id')::uuid);
  if j ->> 'business_id' <> 'bbbbbbbb-0000-4000-8000-00000000b001' then raise exception 'business not recorded'; end if;
  insert into _t (label, ok) values ('advertiser ticket: business context requires membership (member accepted, non-member and bad id refused)', true);
exception when others then insert into _t (label, ok, detail) values ('advertiser ticket membership rule', false, sqlerrm);
end $$;
reset role;

-- ───────────── 3. isolation between beings; non-staff denied on staff RPCs ─────────────
set local role authenticated;
set local request.jwt.claims = :'bob2';
do $$
declare tid uuid := (select v from _v where k = 't1'); f record; n int := 0;
begin
  if jsonb_array_length(public.support_my_tickets() -> 'items') <> 0 then raise exception 'bob sees tickets that are not his'; end if;
  if jsonb_array_length(public.support_my_tickets('all', 'bbbbbbbb-0000-4000-8000-00000000b001') -> 'items') <> 0 then raise exception 'bob sees business tickets'; end if;
  begin perform public.support_get_ticket(tid); raise exception 'bob read alice''s ticket'; exception when no_data_found then null; end;
  begin perform public.support_reply(tid, 'let me in'); raise exception 'bob replied on alice''s ticket'; exception when no_data_found then null; end;
  begin perform public.support_close_ticket(tid); raise exception 'bob closed alice''s ticket'; exception when no_data_found then null; end;
  begin perform public.support_reopen_ticket(tid, 'reopen'); raise exception 'bob reopened alice''s ticket'; exception when no_data_found then null; end;
  begin perform public.support_rate_ticket(tid, 1); raise exception 'bob rated alice''s ticket'; exception when no_data_found then null; end;
  begin perform public.support_create_ticket('billing_ads', 'Invoice question', 'Where do I find my invoice?', '{"business_id":"bbbbbbbb-0000-4000-8000-00000000b001"}');
    raise exception 'bob opened a ticket for alice''s business';
  exception when insufficient_privilege then null; end;
  for f in select p.proname, p.pronargs from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_support\_%' loop
    begin
      execute format('select public.%I(%s)', f.proname, array_to_string(array_fill('null'::text, array[f.pronargs]), ','));
      raise exception 'a regular being was allowed to call %', f.proname;
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  insert into _t (label, ok) values (format('isolation: another being cannot list/read/reply/close/reopen/rate; denied on all %s staff RPCs', n), true);
exception when others then insert into _t (label, ok, detail) values ('isolation between beings', false, sqlerrm);
end $$;
reset role;

-- ───────────── 4. moderator and analyst restrictions; aal1 agent ─────────────
insert into public.user_roles (user_id, role) select id, 'moderator' from _ids where who = 'bob';
set local role authenticated;
set local request.jwt.claims = :'bob2';
do $$
declare tid uuid := (select v from _v where k = 't1'); f record; n int := 0;
begin
  for f in select p.proname, p.pronargs from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_support\_%' loop
    begin
      execute format('select public.%I(%s)', f.proname, array_to_string(array_fill('null'::text, array[f.pronargs]), ','));
      raise exception 'a moderator was allowed to call %', f.proname;
    exception when insufficient_privilege then n := n + 1;
    end;
  end loop;
  begin perform public.admin_support_get(tid); raise exception 'moderator read a ticket'; exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values (format('moderator: denied on all %s support desk RPCs', n), true);
exception when others then insert into _t (label, ok, detail) values ('moderator restrictions', false, sqlerrm);
end $$;
reset role;
delete from public.user_roles where user_id = (select id from _ids where who = 'bob');
insert into public.user_roles (user_id, role) select id, 'analyst' from _ids where who = 'bob';
set local role authenticated;
set local request.jwt.claims = :'bob2';
do $$
declare tid uuid := (select v from _v where k = 't1'); s jsonb;
begin
  s := public.admin_support_stats(30);
  if not (s ?& array['open','pending','unassigned','overdue','backlog_by_category','backlog_by_priority','first_response','resolution','satisfaction','created_in_window','window_days']) then
    raise exception 'stats shape changed: %', s;
  end if;
  if (s ->> 'open')::int < 2 or (s -> 'backlog_by_category' ->> 'bug')::int < 1 then raise exception 'stats do not count the open tickets: %', s; end if;
  if s::text ~* 'alice|handle|requester' then raise exception 'stats contain personal data'; end if;
  begin perform public.admin_support_list(); raise exception 'analyst listed tickets'; exception when insufficient_privilege then null; end;
  begin perform public.admin_support_get(tid); raise exception 'analyst read a ticket'; exception when insufficient_privilege then null; end;
  begin perform public.admin_support_reply(tid, 'hello'); raise exception 'analyst replied'; exception when insufficient_privilege then null; end;
  begin perform public.admin_support_note(tid, 'hello'); raise exception 'analyst wrote a note'; exception when insufficient_privilege then null; end;
  begin perform public.admin_support_macros(); raise exception 'analyst read canned replies'; exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('analyst: aggregate stats only (no personal data); queue, tickets, replies, notes refused', true);
exception when others then insert into _t (label, ok, detail) values ('analyst restrictions', false, sqlerrm);
end $$;
reset role;
delete from public.user_roles where user_id = (select id from _ids where who = 'bob');
set local role authenticated;
set local request.jwt.claims = :'dave1';
do $$ begin
  begin perform public.admin_support_list(); raise exception 'aal1 support agent listed tickets';
  exception when insufficient_privilege then if sqlerrm not like 'mfa_required%' then raise; end if; end;
  insert into _t (label, ok) values ('support agent without MFA (aal1): refused with mfa_required', true);
exception when others then insert into _t (label, ok, detail) values ('support agent aal1', false, sqlerrm);
end $$;
reset role;

-- ───────────── 5. agent works the ticket: assign, note, reply; audit ─────────────
set local role authenticated;
set local request.jwt.claims = :'dave2';
do $$
declare tid uuid := (select v from _v where k = 't1'); me uuid := (select auth.uid()); j jsonb; l jsonb;
begin
  l := public.admin_support_list('active', null, 'unassigned', null, null, false, 0, 30);
  if not exists (select 1 from jsonb_array_elements(l -> 'items') x where (x ->> 'id')::uuid = tid) then raise exception 'ticket missing from the unassigned queue'; end if;
  if (l -> 'counts' ->> 'unassigned')::int < 2 then raise exception 'queue counters wrong: %', l -> 'counts'; end if;
  l := public.admin_support_list('all', 'bug', null, null, 'alert(1)Feed', false, 0, 30);
  if jsonb_array_length(l -> 'items') <> 1 then raise exception 'subject search failed'; end if;
  l := public.admin_support_list('all', null, null, null, '@alice', false, 0, 30);
  if jsonb_array_length(l -> 'items') < 2 then raise exception 'handle search failed'; end if;
  begin perform public.admin_support_assign(tid, (select id from _ids where who = 'alice')); raise exception 'assigned to a non-staff being';
  exception when sqlstate '22023' then null; end;
  perform public.admin_support_assign(tid, me);
  perform public.admin_support_note(tid, 'INTERNAL-SECRET: looks like the known feed cache issue');
  perform public.admin_support_update(tid, null, 2, null);
  j := public.admin_support_reply(tid, 'Thanks — could you tell us which browser you use?');
  if j ->> 'status' <> 'pending' then raise exception 'a staff reply should leave the ticket pending, got %', j ->> 'status'; end if;
  j := public.admin_support_get(tid);
  if j -> 'ticket' -> 'assignee' ->> 'id' <> me::text then raise exception 'assignee not set'; end if;
  if j -> 'ticket' ->> 'first_response_at' is null then raise exception 'first_response_at not set'; end if;
  if not exists (select 1 from jsonb_array_elements(j -> 'messages') m where m ->> 'kind' = 'note' and (m ->> 'internal')::boolean) then raise exception 'staff cannot see the note'; end if;
  if j -> 'requester' ? 'email' or j::text ~* '@test\.local' then raise exception 'requester card exposes the email'; end if;
  if not (j -> 'requester' ?& array['handle','display_name','account_status','created_at','species','posts_count','followers_count']) then raise exception 'requester card incomplete'; end if;
  insert into _t (label, ok) values ('agent: queue filters + search, assign (staff only), note, priority, reply → pending; card has no email', true);
exception when others then insert into _t (label, ok, detail) values ('agent workflow', false, sqlerrm);
end $$;
reset role;
do $$
declare tid uuid := (select v from _v where k = 't1'); dave uuid := (select id from _ids where who = 'dave'); n int;
begin
  select count(distinct a.action) into n from public.admin_audit_log a
   where a.actor_id = dave and a.target_type = 'support_ticket' and a.target_id = tid::text
     and a.action in ('support_ticket_view','support_assign','support_note','support_update','support_reply');
  if n <> 5 then raise exception 'expected 5 audited action kinds, found %', n; end if;
  if exists (select 1 from public.admin_audit_log a where a.target_id = tid::text and (a.details::text like '%INTERNAL-SECRET%' or a.details::text like '%which browser%')) then
    raise exception 'audit log contains message text';
  end if;
  insert into _t (label, ok) values ('audit: view, assign, note, update, reply attributed to the agent; no message text in the log', true);
exception when others then insert into _t (label, ok, detail) values ('audit rows', false, sqlerrm);
end $$;
do $$ begin
  begin
    insert into public.support_messages (ticket_id, author_role, kind, internal, body) values ((select v from _v where k = 't1'), 'staff', 'note', false, 'x');
    raise exception 'a non-internal note was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.support_messages (ticket_id, author_role, kind, internal, body) values ((select v from _v where k = 't1'), 'requester', 'message', true, 'x');
    raise exception 'an internal requester message was accepted';
  exception when check_violation then null; end;
  insert into _t (label, ok) values ('constraints: notes are always internal; internal rows are staff/system only', true);
exception when others then insert into _t (label, ok, detail) values ('message constraints', false, sqlerrm);
end $$;

-- ───────────── 6. requester never sees internal notes; gets notified; transitions ─────────────
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare tid uuid := (select v from _v where k = 't1'); me uuid := (select auth.uid()); j jsonb; n jsonb;
begin
  j := public.support_get_ticket(tid);
  if j::text like '%INTERNAL-SECRET%' then raise exception 'internal note leaked to the requester'; end if;
  if exists (select 1 from jsonb_array_elements(j -> 'messages') m where m ->> 'kind' = 'note' or m ? 'internal' or m ? 'author' or m -> 'meta' ->> 'event' in ('assigned','priority')) then
    raise exception 'internal rows or staff identity leaked: %', j -> 'messages';
  end if;
  if j::text ~* 'dave' or j -> 'ticket' ?| array['priority','assignee'] then raise exception 'staff identity or staff fields leaked'; end if;
  if jsonb_array_length(j -> 'messages') <> 2 then raise exception 'expected 2 visible messages, got %', jsonb_array_length(j -> 'messages'); end if;
  if public.support_my_tickets()::text like '%INTERNAL-SECRET%' then raise exception 'note leaked through the list preview'; end if;
  select payload into n from public.notifications where user_id = me and entity_type = 'support_ticket' and entity_id = tid order by created_at desc limit 1;
  if n is null or n ->> 'href' <> '/support/tickets/' || tid or n ->> 'text' is null then raise exception 'reply notification missing or malformed: %', n; end if;
  if exists (select 1 from public.notifications where user_id = me and payload::text like '%INTERNAL-SECRET%') then raise exception 'note leaked through a notification'; end if;
  -- pending → open on the requester's answer
  j := public.support_reply(tid, 'Firefox on Linux.');
  if j ->> 'status' <> 'open' then raise exception 'requester reply should reopen the wait on staff'; end if;
  begin perform public.support_reopen_ticket(tid, 'still broken'); raise exception 'reopened an open ticket'; exception when sqlstate '22023' then null; end;
  insert into _t (label, ok) values ('requester: sees the reply, never the note/internal events/staff identity; notified with href; reply → open', true);
exception when others then insert into _t (label, ok, detail) values ('requester view + notification', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'dave2';
do $$
declare tid uuid := (select v from _v where k = 't1'); j jsonb;
begin
  j := public.admin_support_reply(tid, 'Fixed — please reload.', 'resolved');
  if j ->> 'status' <> 'resolved' then raise exception 'resolve failed'; end if;
  begin perform public.admin_support_update(tid, 'nonsense', null, null); raise exception 'unknown status accepted'; exception when sqlstate '22023' then null; end;
  insert into _t (label, ok) values ('agent: reply + resolve', true);
exception when others then insert into _t (label, ok, detail) values ('agent resolve', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare tid uuid := (select v from _v where k = 't1'); j jsonb;
begin
  begin perform public.support_reply(tid, 'thanks'); raise exception 'reply accepted on a resolved ticket'; exception when sqlstate '22023' then null; end;
  begin perform public.support_rate_ticket(tid, 9); raise exception 'rating 9 accepted'; exception when sqlstate '22023' then null; end;
  perform public.support_rate_ticket(tid, 4, 'Quick answer');
  j := public.support_close_ticket(tid);
  if j ->> 'status' <> 'closed' then raise exception 'close failed'; end if;
  begin perform public.support_close_ticket(tid); raise exception 'closed twice'; exception when sqlstate '22023' then null; end;
  j := public.support_reopen_ticket(tid, 'It broke again today.');
  if j ->> 'status' <> 'open' then raise exception 'reopen failed'; end if;
  j := public.support_get_ticket(tid);
  if j -> 'ticket' ->> 'satisfaction' is not null then raise exception 'rating should be cleared on reopen'; end if;
  perform public.support_close_ticket(tid);
  insert into _t (label, ok) values ('transitions: resolved → rate → closed → reopen (rating cleared) → closed; invalid moves refused', true);
exception when others then insert into _t (label, ok, detail) values ('status transitions', false, sqlerrm);
end $$;
reset role;
update public.support_tickets set closed_at = now() - interval '15 days' where id = (select v from _v where k = 't1');
set local role authenticated;
set local request.jwt.claims = :'alice2';
do $$
declare tid uuid := (select v from _v where k = 't1');
begin
  begin perform public.support_reopen_ticket(tid, 'one more thing'); raise exception 'reopened after the reopen window';
  exception when sqlstate '22023' then null; end;
  if (public.support_get_ticket(tid) -> 'can' ->> 'reopen')::boolean then raise exception 'can.reopen still true after the window'; end if;
  insert into _t (label, ok) values ('reopen window: refused after support.reopen_days', true);
exception when others then insert into _t (label, ok, detail) values ('reopen window', false, sqlerrm);
end $$;
reset role;

-- ───────────── 7. rate limit ─────────────
update public.app_settings set value = '2' where key = 'limits.support_tickets_per_day';
set local role authenticated;
set local request.jwt.claims = :'bob2';
do $$ begin
  perform public.support_create_ticket('other', 'First request', 'This is the first request body.');
  perform public.support_create_ticket('other', 'Second request', 'This is the second request body.');
  begin perform public.support_create_ticket('other', 'Third request', 'This is the third request body.'); raise exception 'third ticket accepted over the daily limit';
  exception when sqlstate 'PT429' then null; end;
  insert into _t (label, ok) values ('rate limit: new requests per day enforced (PT429)', true);
exception when others then insert into _t (label, ok, detail) values ('rate limit', false, sqlerrm);
end $$;
reset role;

-- ───────────── 8. stats reflect the work ─────────────
set local role authenticated;
set local request.jwt.claims = :'carol2';
do $$
declare s jsonb := public.admin_support_stats(30);
begin
  if (s -> 'first_response' ->> 'n')::int < 1 or s -> 'first_response' ->> 'median_minutes' is null then raise exception 'first response not measured: %', s; end if;
  if (s -> 'resolution' ->> 'n')::int < 1 then raise exception 'resolution not measured: %', s; end if;
  insert into _t (label, ok) values ('stats: first response and resolution measured from real tickets', true);
exception when others then insert into _t (label, ok, detail) values ('stats', false, sqlerrm);
end $$;
reset role;

-- ───────────── summary ─────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || label || coalesce('  -> ' || detail, '') from _t order by at;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from _t;
\pset tuples_only off
do $$ begin
  if exists (select 1 from _t where not ok) then raise exception 'support tests failed'; end if;
end $$;
rollback;
