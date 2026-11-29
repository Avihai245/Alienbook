-- Admin v2 tests (migration 20261130000700). LOCAL stack only:
--   psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/admin_v2.test.sql
-- One transaction, rolled back. Roles are simulated like PostgREST does it (role + JWT claims).
-- Fixtures created inside the transaction: v2sa (super_admin), v2sa2 (second super_admin), v2admin,
-- v2mod, v2support, v2analyst, v2user (regular), v2new (regular, new account).
\set QUIET on
\pset footer off
begin;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', h || '@v2test.local', '', now(),
       '{"provider":"email"}', json_build_object('handle', h, 'display_name', initcap(h))::jsonb, now(), now()
  from unnest(array['v2sa','v2sa2','v2admin','v2mod','v2support','v2analyst','v2user','v2new']) h;
update public.profiles set onboarding_complete = true, is_test = true where id in (select id from auth.users where email like '%@v2test.local');

create temp table _t (at timestamptz not null default clock_timestamp(), label text not null, ok boolean not null, detail text);
grant select, insert on _t to public;
create temp table _ids as select split_part(email, '@', 1) as h, id from auth.users where email like '%@v2test.local';
grant select on _ids to public;
create temp table _matrix (fn text, call text, roles text[]);
grant select on _matrix to public;

update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
-- authenticators first, then roles: factors verified when a role is granted are approved automatically
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), id, 'v2-test', 'totp', 'verified', now(), now() from _ids;
insert into public.user_roles (user_id, role)
select i.id, x.r::public.app_role from _ids i join (values ('v2sa','super_admin'),('v2sa2','super_admin'),('v2admin','admin'),('v2mod','moderator'),('v2support','support'),('v2analyst','analyst')) x(h, r) on x.h = i.h;
insert into private.staff_factor_approvals (factor_id, user_id)
select f.id, f.user_id from auth.mfa_factors f join _ids i on i.id = f.user_id where f.status = 'verified' on conflict do nothing;

select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as sa from _ids where h = 'v2sa' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal1"}', id) as sa1 from _ids where h = 'v2sa' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as admin from _ids where h = 'v2admin' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as mod from _ids where h = 'v2mod' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as support from _ids where h = 'v2support' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as analyst from _ids where h = 'v2analyst' \gset
select format('{"sub":"%s","role":"authenticated","aal":"aal2"}', id) as usr from _ids where h = 'v2user' \gset

-- who may call what (the same table the docs print)
insert into _matrix values
  ('admin_overview',          'public.admin_overview()',                                    array['super_admin','admin','moderator','support','analyst']),
  ('admin_attention',         'public.admin_attention()',                                   array['super_admin','admin','moderator','support','analyst']),
  ('admin_health',            'public.admin_health(7)',                                     array['super_admin','admin','moderator','support','analyst']),
  ('admin_growth',            'public.admin_growth(30, ''real'')',                          array['super_admin','admin','analyst']),
  ('admin_list_restrictions', 'public.admin_list_restrictions(''all'', null, 0, 10)',       array['super_admin','admin','moderator','support']),
  ('admin_list_staff',        'public.admin_list_staff()',                                  array['super_admin','admin']),
  ('admin_export_audit',      'public.admin_export_audit(null, null, null, null, null, 5)', array['super_admin']),
  ('admin_lookup',            'public.admin_lookup(''v2user'')',                            array['super_admin','admin','moderator','support']),
  ('admin_ranking_config',    'public.admin_ranking_config()',                              array['super_admin','admin','analyst']),
  ('admin_ranking_health',    'public.admin_ranking_health(7)',                             array['super_admin','admin','analyst']),
  ('admin_ranking_preview',   'public.admin_ranking_preview(''v2user'', ''best'', 5)',      array['super_admin','admin']),
  ('admin_list_reach_limits', 'public.admin_list_reach_limits()',                           array['super_admin','admin','moderator']);

-- fixtures for the anomaly rules (as postgres): a report surge on v2user, five identical posts and a follow burst by v2new
insert into public.transmissions (id, author_id, content) select 'aaaaaaaa-0000-4000-8000-0000000000f1', id, 'admin v2 fixture post' from _ids where h = 'v2user';
insert into public.reports (reporter_id, target_type, target_id, reason, target_owner_id)
select r.id, 'transmission', 'aaaaaaaa-0000-4000-8000-0000000000f1', 'spam', (select id from _ids where h = 'v2user')
  from _ids r where r.h in ('v2new', 'v2mod', 'v2support');
insert into public.transmissions (author_id, content)
select (select id from _ids where h = 'v2new'), 'Totally identical fixture text for the duplicate rule' from generate_series(1, 5);
insert into private.rate_events (user_id, kind) select (select id from _ids where h = 'v2new'), 'follows' from generate_series(1, 45);

-- ───────────── 1. role matrix of the v2 RPCs (and the ranking/reach reads the console uses) ─────────────
do $$
declare m record; r record; allowed boolean; got boolean; bad text := ''; n int := 0;
begin
  for r in select * from (values ('super_admin','v2sa'),('admin','v2admin'),('moderator','v2mod'),('support','v2support'),('analyst','v2analyst'),('regular','v2user')) x(role, h) loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated","aal":"aal2"}', (select id from _ids where h = r.h)), true);
    set local role authenticated;
    for m in select * from _matrix loop
      allowed := r.role = any(m.roles);
      begin execute 'select ' || m.call; got := true;
      exception when insufficient_privilege then got := false; end;
      if got is distinct from allowed then bad := bad || format(' %s/%s=%s', m.fn, r.role, got); end if;
      n := n + 1;
    end loop;
    reset role;
  end loop;
  if bad <> '' then raise exception 'matrix mismatch:%', bad; end if;
  insert into _t (label, ok) values (format('role matrix: %s role × RPC combinations behave as documented', n), true);
exception when others then reset role; insert into _t (label, ok, detail) values ('role matrix of the v2 RPCs', false, sqlerrm);
end $$;
reset role;

-- ───────────── 2. aal1 staff session: every v2 RPC refuses ─────────────
set local role authenticated;
set local request.jwt.claims = :'sa1';
do $$
declare m record; n int := 0;
begin
  for m in select * from _matrix loop
    begin execute 'select ' || m.call; raise exception 'aal1 session was allowed to call %', m.fn;
    exception when insufficient_privilege then n := n + 1; end;
  end loop;
  if (public.admin_session() ->> 'mfa_ok')::boolean then raise exception 'admin_session reports mfa_ok for aal1'; end if;
  insert into _t (label, ok) values (format('aal1 super_admin: mfa_required on all %s RPCs; admin_session still answers (for the gate)', n), true);
exception when others then insert into _t (label, ok, detail) values ('aal1 denied', false, sqlerrm);
end $$;
reset role;

-- ───────────── 3. analyst is read-only and sees no account handles ─────────────
set local role authenticated;
set local request.jwt.claims = :'analyst';
do $$
declare s jsonb; a jsonb; r jsonb; uid uuid := (select id from _ids where h = 'v2user');
begin
  s := public.admin_session() -> 'permissions';
  if not ((s ->> 'growth')::boolean and (s ->> 'ranking')::boolean and (s ->> 'revenue')::boolean and (s ->> 'health')::boolean) then raise exception 'analyst read permissions missing: %', s; end if;
  if (s ->> 'ranking_edit')::boolean or (s ->> 'restrictions')::boolean or (s ->> 'reach')::boolean or (s ->> 'staff')::boolean
     or (s ->> 'audit_export')::boolean or (s ->> 'users')::boolean or (s ->> 'support')::boolean or (s ->> 'ads')::boolean then raise exception 'analyst has a write/PII permission: %', s; end if;
  a := public.admin_attention();
  select x into r from jsonb_array_elements(a -> 'rules') x where x ->> 'key' = 'report_surge';
  if not (r ->> 'firing')::boolean then raise exception 'report surge not firing: %', r; end if;
  if jsonb_array_length(r -> 'subjects') <> 0 or not (r ->> 'subjects_hidden')::boolean then raise exception 'analyst received subjects: %', r; end if;
  if a::text like '%v2user%' or a::text like '%identical fixture%' then raise exception 'analyst payload contains handles or text samples'; end if;
  if (public.admin_overview() -> 'attention')::text like '%v2user%' then raise exception 'overview leaks subjects to analyst'; end if;
  begin perform public.admin_set_ranking((select x ->> 'key' from jsonb_array_elements(public.admin_ranking_config()) x limit 1), null); raise exception 'analyst changed ranking';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_ranking_recompute(); raise exception 'analyst recomputed ranking signals';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_reach_limit(uid, 0.5, 7, 'analyst should not'); raise exception 'analyst reduced reach';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_account_status(uid, 'suspended', 1, 'analyst should not'); raise exception 'analyst suspended';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_approve_staff_factors(uid); raise exception 'analyst approved factors';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_decide_appeal(gen_random_uuid(), 'upheld', null); raise exception 'analyst decided an appeal';
  exception when insufficient_privilege then null; end;
  begin perform 1 from private.metrics_daily limit 1; raise exception 'analyst read the rollup table directly';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('analyst: reads growth/ranking/health, attention without handles or samples; every write refused', true);
exception when others then insert into _t (label, ok, detail) values ('analyst read-only', false, sqlerrm);
end $$;
reset role;

-- ───────────── 4. anomaly rules fire with subjects for a moderator; thresholds come from app_settings ─────────────
set local role authenticated;
set local request.jwt.claims = :'mod';
do $$
declare a jsonb := public.admin_attention() -> 'rules'; r jsonb; k text;
begin
  if jsonb_array_length(a) <> 8 then raise exception 'expected 8 rules, got %', jsonb_array_length(a); end if;
  foreach k in array array['report_surge', 'duplicate_content', 'new_account_burst'] loop
    select x into r from jsonb_array_elements(a) x where x ->> 'key' = k;
    if not (r ->> 'firing')::boolean or jsonb_array_length(r -> 'subjects') = 0 then raise exception '% not firing with subjects: %', k, r; end if;
    if r ->> 'explain' is null or r ->> 'href' is null then raise exception '% lacks explanation or link', k; end if;
  end loop;
  select x into r from jsonb_array_elements(a) x where x ->> 'key' = 'report_surge';
  if (r -> 'subjects' -> 0 ->> 'label') <> '@v2user' or (r -> 'subjects' -> 0 ->> 'n')::int <> 3 then raise exception 'report surge subject wrong: %', r; end if;
  if jsonb_array_length(public.admin_overview() -> 'attention') < 3 then raise exception 'overview does not list the firing rules'; end if;
  insert into _t (label, ok) values ('attention: report surge, duplicate text and new-account burst fire with linked subjects (moderator)', true);
exception when others then insert into _t (label, ok, detail) values ('attention rules', false, sqlerrm);
end $$;
reset role;
update public.app_settings set value = '10' where key = 'anomaly.report_surge_reports';
set local role authenticated;
set local request.jwt.claims = :'mod';
do $$
declare r jsonb;
begin
  select x into r from jsonb_array_elements(public.admin_attention() -> 'rules') x where x ->> 'key' = 'report_surge';
  if (r ->> 'firing')::boolean then raise exception 'rule ignores its threshold: %', r; end if;
  insert into _t (label, ok) values ('attention: raising anomaly.report_surge_reports silences the rule', true);
exception when others then insert into _t (label, ok, detail) values ('attention thresholds', false, sqlerrm);
end $$;
reset role;

-- signup spike counts real signups only: test accounts (QA, staff checks) never raise it
do $$
declare before numeric; sig numeric;
begin
  select (x ->> 'value')::numeric into before from jsonb_array_elements(private.attention(false)) x where x ->> 'key' = 'signup_spike';
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', h || '@v2spike.local', '', now(),
         '{"provider":"email"}', json_build_object('handle', h, 'display_name', h)::jsonb, now(), now()
    from unnest(array['v2spk1','v2spk2','v2spk3','v2spk4','v2spk5']) h;
  update public.profiles set is_test = true where handle in ('v2spk1','v2spk2','v2spk3');
  select (x ->> 'value')::numeric into sig from jsonb_array_elements(private.attention(false)) x where x ->> 'key' = 'signup_spike';
  if sig <> before + 2 then raise exception 'signup spike counted test accounts: before %, after %', before, sig; end if;
  insert into _t (label, ok) values ('attention: signup spike counts real signups only (test accounts and demo excluded)', true);
exception when others then insert into _t (label, ok, detail) values ('attention signup spike', false, sqlerrm);
end $$;

-- ───────────── 5. rollup: idempotent, matches the source tables ─────────────
do $$
declare today date := (now() at time zone 'utc')::date; a jsonb; b jsonb; direct int; rolled int;
begin
  perform private.metrics_refresh(today - 1, today); perform private.metrics_refresh_cohorts(today - 2);
  select jsonb_agg(to_jsonb(m) - 'refreshed_at' order by m.day, m.user_type) into a from private.metrics_daily m where m.day >= today - 1;
  perform private.metrics_refresh(today - 1, today); perform private.metrics_refresh_cohorts(today - 2);
  select jsonb_agg(to_jsonb(m) - 'refreshed_at' order by m.day, m.user_type) into b from private.metrics_daily m where m.day >= today - 1;
  if a is distinct from b then raise exception 'second refresh changed the rows'; end if;
  if (select count(*) from private.metrics_daily where day >= today - 1) <> 6 then raise exception 'expected 6 rows for two days'; end if;
  select count(*) into direct from public.profiles p where p.is_test and not p.is_demo and p.created_at >= (today::timestamp at time zone 'utc');
  select signups into rolled from private.metrics_daily where day = today and user_type = 'test';
  if direct <> rolled or rolled < 8 then raise exception 'signups: rollup % vs profiles %', rolled, direct; end if;
  select count(*) into direct from public.transmissions t join public.profiles p on p.id = t.author_id
   where p.is_test and not p.is_demo and t.parent_id is null and t.inserted_at >= (today::timestamp at time zone 'utc');
  select posts into rolled from private.metrics_daily where day = today and user_type = 'test';
  if direct <> rolled or rolled < 6 then raise exception 'posts: rollup % vs transmissions %', rolled, direct; end if;
  if (select dau from private.metrics_daily where day = today and user_type = 'demo') is not null then raise exception 'demo profiles must not have DAU'; end if;
  insert into _t (label, ok) values ('rollup: refresh is idempotent and equals direct counts (signups, posts); demo has no activity metrics', true);
exception when others then insert into _t (label, ok, detail) values ('rollup refresh', false, sqlerrm);
end $$;

set local role authenticated;
set local request.jwt.claims = :'analyst';
do $$
declare g jsonb := public.admin_growth(30, 'test'); o jsonb;
begin
  if jsonb_array_length(g -> 'series') <> 30 then raise exception 'series should have 30 days'; end if;
  if g -> 'cohorts' is null or g -> 'top_hashtags' is null or g -> 'top_communities' is null or g -> 'concentration' is null then raise exception 'growth payload incomplete'; end if;
  begin perform public.admin_growth(30, 'everyone'); raise exception 'unknown user type accepted';
  exception when invalid_parameter_value then null; end;
  o := public.admin_overview();
  if jsonb_array_length(o -> 'series') <> 30 or o -> 'week' is null or o -> 'safety' ->> 'open' is null or o -> 'automation' is null then raise exception 'overview payload incomplete'; end if;
  insert into _t (label, ok) values ('growth and overview payloads: 30-day series, cohorts, top lists, safety, automation', true);
exception when others then insert into _t (label, ok, detail) values ('growth/overview payload', false, sqlerrm);
end $$;
reset role;

-- ───────────── 6. reduced reach → appeal → overturned lifts it (notified, audited) ─────────────
set local role authenticated;
set local request.jwt.claims = :'mod';
do $$
declare uid uuid := (select id from _ids where h = 'v2user'); l jsonb;
begin
  perform public.admin_set_reach_limit(uid, 0.25, 14, 'v2 test: repeated spam');
  l := public.admin_list_restrictions('reach', uid, 0, 10);
  if jsonb_array_length(l -> 'items') <> 1 or (l -> 'items' -> 0 ->> 'set_by') <> 'v2mod' or (l -> 'items' -> 0 ->> 'reason') <> 'v2 test: repeated spam'
     or (l -> 'items' -> 0 ->> 'multiplier')::numeric <> 0.25 or l -> 'items' -> 0 ->> 'expires_at' is null then raise exception 'reach row wrong: %', l; end if;
  insert into _t (label, ok) values ('restrictions: reduced reach is listed with reason, actor, multiplier and expiry', true);
exception when others then insert into _t (label, ok, detail) values ('restrictions list (reach)', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'usr';
do $$
declare uid uuid := (select auth.uid()); r jsonb;
begin
  r := public.submit_appeal('profile', uid::text, 'Please review, I did not spam anyone.');
  if not (r ->> 'ok')::boolean then raise exception 'appeal not created'; end if;
  if not exists (select 1 from public.notifications n where n.user_id = uid and n.payload ->> 'text' like 'Your posts are being recommended less widely%') then
    raise exception 'the being was not told about the reduced reach'; end if;
  insert into _t (label, ok) values ('reduced reach: the being is notified and can appeal', true);
exception when others then insert into _t (label, ok, detail) values ('reach notice + appeal', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'support';
do $$
declare uid uuid := (select id from _ids where h = 'v2user'); a jsonb;
begin
  a := public.admin_list_appeals('open', 0, 50);
  if not exists (select 1 from jsonb_array_elements(a -> 'items') x where x ->> 'target_id' = uid::text and (x -> 'reach' ->> 'multiplier')::numeric = 0.25) then
    raise exception 'appeal queue does not show the reach limit'; end if;
  begin perform public.admin_decide_appeal((select (x ->> 'id')::uuid from jsonb_array_elements(a -> 'items') x where x ->> 'target_id' = uid::text), 'overturned', null);
    raise exception 'support decided an appeal';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_reach_limit(uid, null, null, null); raise exception 'support lifted a reach limit';
  exception when insufficient_privilege then null; end;
  if jsonb_array_length(public.admin_list_restrictions('reach', uid, 0, 10) -> 'items') <> 1 then raise exception 'support cannot read restrictions'; end if;
  insert into _t (label, ok) values ('support: reads restrictions and appeals (with the reach limit in force); cannot decide or lift', true);
exception when others then insert into _t (label, ok, detail) values ('support read-only on restrictions', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'mod';
do $$
declare uid uuid := (select id from _ids where h = 'v2user'); aid uuid; r jsonb;
begin
  select (x ->> 'id')::uuid into aid from jsonb_array_elements(public.admin_list_appeals('open', 0, 100) -> 'items') x where x ->> 'target_id' = uid::text;
  r := public.admin_decide_appeal(aid, 'overturned', 'v2 test: mistake');
  if not (r ->> 'reach_lifted')::boolean then raise exception 'reach not lifted: %', r; end if;
  if jsonb_array_length(public.admin_list_restrictions('all', uid, 0, 10) -> 'items') <> 0 then raise exception 'restriction still listed'; end if;
  -- suspension: listed with actor and expiry, lifted through the audited RPC
  perform public.admin_set_account_status(uid, 'suspended', 3, 'v2 test suspension');
  r := public.admin_list_restrictions('suspended', uid, 0, 10) -> 'items' -> 0;
  if r ->> 'set_by' <> 'v2mod' or r ->> 'reason' <> 'v2 test suspension' or r ->> 'expires_at' is null then raise exception 'suspension row wrong: %', r; end if;
  perform public.admin_set_account_status(uid, 'active', null, null);
  if jsonb_array_length(public.admin_list_restrictions('all', uid, 0, 10) -> 'items') <> 0 then raise exception 'suspension still listed after lift'; end if;
  insert into _t (label, ok) values ('appeal overturned lifts the reach limit; suspension listed with reason/actor/expiry and lifted', true);
exception when others then insert into _t (label, ok, detail) values ('appeal decision + suspension lift', false, sqlerrm);
end $$;
reset role;
do $$
declare uid uuid := (select id from _ids where h = 'v2user'); n int;
begin
  if (select reach_multiplier from public.author_signals where author_id = uid) <> 1 then raise exception 'multiplier not restored'; end if;
  select count(*) into n from public.admin_audit_log a where a.target_id = uid::text and a.action in ('reach_limit', 'reach_restore', 'user_suspend', 'user_restore')
     and a.actor_id = (select id from _ids where h = 'v2mod');
  if n <> 4 then raise exception 'expected 4 audit rows for the being, found %', n; end if;
  if not exists (select 1 from public.admin_audit_log a where a.action = 'appeal_overturned' and (a.details ->> 'reach_lifted')::boolean) then raise exception 'appeal audit row missing'; end if;
  if not exists (select 1 from public.notifications x where x.user_id = uid and x.payload ->> 'event' = 'appeal_overturned') then raise exception 'appellant not notified'; end if;
  insert into _t (label, ok) values ('audit: reach_limit, reach_restore, user_suspend, user_restore, appeal_overturned written; appellant notified', true);
exception when others then insert into _t (label, ok, detail) values ('audit rows of restrictions', false, sqlerrm);
end $$;

-- ───────────── 7. staff list and authenticator approval ─────────────
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), id, 'v2-new-phone', 'totp', 'verified', now(), now() from _ids where h = 'v2mod';
set local role authenticated;
set local request.jwt.claims = :'mod';
do $$ begin
  begin perform public.admin_overview(); raise exception 'moderator with an unapproved authenticator kept access';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('staff: a newly enrolled authenticator blocks access until approved', true);
exception when others then insert into _t (label, ok, detail) values ('unapproved authenticator blocks', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'admin';
do $$
declare s jsonb := public.admin_list_staff(); r jsonb; mid uuid := (select id from _ids where h = 'v2mod');
begin
  select x into r from jsonb_array_elements(s -> 'items') x where x -> 'being' ->> 'handle' = 'v2mod';
  if (r ->> 'factors_pending')::int <> 1 or (r ->> 'factors_ok')::boolean or r -> 'roles' <> '["moderator"]'::jsonb then raise exception 'staff row wrong: %', r; end if;
  if s::text like '%@v2test.local%' then raise exception 'staff list exposes emails'; end if;
  begin perform public.admin_approve_staff_factors(mid); raise exception 'admin approved an authenticator';
  exception when insufficient_privilege then null; end;
  begin perform public.admin_set_role(mid, 'admin', true); raise exception 'admin granted a role';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('staff list (admin, read-only): roles and pending authenticator shown, no emails; approve/grant refused', true);
exception when others then insert into _t (label, ok, detail) values ('staff list', false, sqlerrm);
end $$;
reset role;
set local role authenticated;
set local request.jwt.claims = :'sa';
do $$
declare mid uuid := (select id from _ids where h = 'v2mod'); r jsonb;
begin
  perform public.admin_approve_staff_factors(mid);
  select x into r from jsonb_array_elements(public.admin_list_staff() -> 'items') x where x -> 'being' ->> 'handle' = 'v2mod';
  if (r ->> 'factors_pending')::int <> 0 or not (r ->> 'factors_ok')::boolean then raise exception 'still pending after approval: %', r; end if;
  begin perform public.admin_approve_staff_factors((select auth.uid())); raise exception 'self-approval accepted';
  exception when insufficient_privilege then null; end;
  insert into _t (label, ok) values ('staff: super_admin approves the authenticator (audited); self-approval refused', true);
exception when others then insert into _t (label, ok, detail) values ('authenticator approval', false, sqlerrm);
end $$;
reset role;

-- ───────────── 8. audit export and lookup ─────────────
set local role authenticated;
set local request.jwt.claims = :'sa';
do $$
declare e jsonb; uid uuid := (select id from _ids where h = 'v2user'); l jsonb;
begin
  e := public.admin_export_audit('reach_limit', 'v2mod', null, null, null, 100);
  if (e ->> 'count')::int <> 1 or (e -> 'rows' -> 0 ->> 'actor') <> 'v2mod' or (e -> 'rows' -> 0 ->> 'target_id') <> uid::text then raise exception 'export wrong: %', e; end if;
  begin perform public.admin_export_audit(null, 'no_such_being_v2', null, null, null, 10); raise exception 'unknown actor accepted';
  exception when no_data_found then null; end;
  l := public.admin_lookup('@V2User');
  if l ->> 'kind' <> 'user' or l ->> 'id' <> uid::text then raise exception 'handle lookup: %', l; end if;
  if public.admin_lookup(uid::text) ->> 'kind' <> 'user' then raise exception 'id lookup failed'; end if;
  if public.admin_lookup('aaaaaaaa-0000-4000-8000-0000000000f1') ->> 'kind' <> 'post' then raise exception 'post lookup failed'; end if;
  if public.admin_lookup('nobody_here_v2') ->> 'kind' <> 'none' then raise exception 'unknown lookup should be none'; end if;
  insert into _t (label, ok) values ('audit export filters by action/actor; global jump resolves handle, being id and post id', true);
exception when others then insert into _t (label, ok, detail) values ('audit export + lookup', false, sqlerrm);
end $$;
reset role;
do $$ begin
  if not exists (select 1 from public.admin_audit_log a where a.action = 'audit_export' and a.actor_id = (select id from _ids where h = 'v2sa')
                   and (a.details ->> 'rows')::int = 1 and a.details -> 'filters' ->> 'action' = 'reach_limit') then raise exception 'export was not audited'; end if;
  if not exists (select 1 from public.admin_audit_log a where a.action = 'staff_factor_approve' and a.target_id = (select id::text from _ids where h = 'v2mod')) then raise exception 'approval was not audited'; end if;
  begin update public.admin_audit_log set action = 'x' where action = 'audit_export'; raise exception 'audit row was editable';
  exception when others then if sqlerrm = 'audit row was editable' then raise; end if; end;
  insert into _t (label, ok) values ('audit: the export and the authenticator approval are themselves recorded; rows immutable', true);
exception when others then insert into _t (label, ok, detail) values ('export/approval audited', false, sqlerrm);
end $$;

-- ───────────── summary ─────────────
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || label || coalesce('  -> ' || detail, '') from _t order by at;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from _t;
\pset tuples_only off
do $$ begin
  if exists (select 1 from _t where not ok) then raise exception 'admin v2 tests failed'; end if;
end $$;
rollback;
