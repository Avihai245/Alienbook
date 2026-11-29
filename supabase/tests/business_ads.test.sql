-- Business Manager / Ads (migration 20261130000200). NON-PRODUCTION databases only.
--   psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/business_ads.test.sql
-- Covers: role matrix, isolation between businesses, payment/approval bypass attempts, delivery rules
-- (targeting, frequency cap, pacing, budgets, spend cap), click/impression fraud rules, ledger + invoices,
-- staff RPC permissions, and real concurrency (section 0).
-- Section 0 needs separate sessions, so it runs through dblink on its own committed fixtures and deletes them
-- again (as the database owner with triggers off — possible only on a local stack). Everything after it is one
-- transaction that is rolled back.
set client_min_messages = warning;
\o /dev/null

create temp table t_results (name text, ok boolean, detail text);
grant all on t_results to anon, authenticated;

create function pg_temp.as_user(_uid uuid, _aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated', 'aal', _aal)::text, true);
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
  begin
    execute _sql;
    insert into t_results values (_name, false, 'statement succeeded but should have failed');
  exception when others then
    get stacked diagnostics msg = message_text;
    insert into t_results values (_name, msg ~* _pattern, msg);
  end;
end $$;
-- true when the statement runs without error
create function pg_temp.runs(_sql text) returns boolean language plpgsql as $$
begin execute _sql; return true; exception when others then return false; end $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── 0. concurrency: parallel serving cannot overspend, parallel replays count once ──────
-- 15 sessions hit one ad account at the same moment: an open transaction holds the account row while they
-- queue up (asserted via pg_stat_activity), then releases it. Balance $3.00, CPM $1,000 = $1.00 per impression.
--   a) one viewer, 5 sessions in parallel  → exactly 1 impression (dedupe under concurrency)
--   b) 10 viewers in parallel, $2.00 left  → exactly 2 impressions, balance never below what was accrued
create temp table t_conc_ext as select exists (select 1 from pg_extension where extname = 'dblink') as had;
create extension if not exists dblink with schema extensions;   -- removed again below unless it was already installed
create function pg_temp.conc_cleanup() returns text language sql as $f$ select $q$
  begin;
  set local session_replication_role = replica;
  create temp table bac_b on commit drop as select id from public.businesses where name = 'BA concurrency race';
  create temp table bac_c on commit drop as select id from public.ad_campaigns where business_id in (select id from bac_b);
  create temp table bac_u on commit drop as select id from auth.users where email like 'bac\_%@x.test';
  delete from public.ad_invoice_lines where business_id in (select id from bac_b);
  delete from public.ad_invoices where business_id in (select id from bac_b);
  delete from public.ad_ledger where business_id in (select id from bac_b);
  delete from public.ad_daily_stats where business_id in (select id from bac_b);
  delete from public.ad_impressions where campaign_id in (select id from bac_c) or user_id in (select id from bac_u);
  delete from public.ad_clicks where campaign_id in (select id from bac_c) or user_id in (select id from bac_u);
  delete from public.ad_reviews where campaign_id in (select id from bac_c);
  delete from public.ad_targeting where campaign_id in (select id from bac_c);
  delete from public.ad_creatives where business_id in (select id from bac_b);
  delete from public.ad_campaigns where business_id in (select id from bac_b);
  delete from public.ad_accounts where business_id in (select id from bac_b);
  delete from public.business_members where business_id in (select id from bac_b);
  delete from public.businesses where id in (select id from bac_b);
  delete from public.admin_audit_log where actor_id in (select id from bac_u) or target_id in (select id::text from bac_b);
  delete from public.notifications where user_id in (select id from bac_u) or actor_id in (select id from bac_u);
  commit;
  delete from private.staff_factor_approvals where user_id in (select id from auth.users where email like 'bac\_%@x.test');
  delete from public.user_roles where user_id in (select id from auth.users where email like 'bac\_%@x.test');
  delete from auth.users where email like 'bac\_%@x.test';
$q$ $f$;

do $conc$
declare
  conn text := format('dbname=%s user=postgres password=postgres host=%s port=%s', current_database(), host(inet_server_addr()), inet_server_port());
  own uuid := '40000000-0000-4000-8001-000000000001'; staff uuid := '40000000-0000-4000-8001-000000000002';
  biz uuid; camp uuid; ad uuid; acc uuid; waiting int; served int; i int; ok boolean; state text; ledger text; old jsonb;
  claims text; worker text;
begin
  perform extensions.dblink_connect('bac_ctl', conn);
  perform extensions.dblink_exec('bac_ctl', pg_temp.conc_cleanup());
  select jsonb_object_agg(key, value) into old from public.app_settings
   where key in ('features.ads', 'ads.impression_min_gap_seconds', 'ads.frequency_cap_per_day', 'ads.billing_threshold_cents', 'ads.pacing_burst_pct',
                 'ads.min_audience', 'ads.min_viewer_age_hours');
  begin
    -- committed fixtures: owner, staff (admin with an approved factor), 12 viewers
    perform extensions.dblink_exec('bac_ctl', $q$
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      select '00000000-0000-0000-0000-000000000000', ('40000000-0000-4000-8001-0000000000' || n)::uuid, 'authenticated', 'authenticated',
             'bac_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'bac_' || h)::jsonb, now(), now()
        from (values ('01','owner'), ('02','staff'), ('10','v0'), ('11','v1'), ('12','v2'), ('13','v3'), ('14','v4'), ('15','v5'), ('16','v6'),
                     ('17','v7'), ('18','v8'), ('19','v9'), ('20','va'), ('21','vb')) v(n, h);
      update public.profiles set onboarding_complete = true, is_test = true where id::text like '40000000-0000-4000-8001-0000000000%';
      insert into public.user_roles (user_id, role) values ('40000000-0000-4000-8001-000000000002', 'admin');
      insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
      values (gen_random_uuid(), '40000000-0000-4000-8001-000000000002', 'bac-test', 'totp', 'verified', now(), now());
      insert into private.staff_factor_approvals (factor_id, user_id)
      select f.id, f.user_id from auth.mfa_factors f where f.friendly_name = 'bac-test' on conflict do nothing;
      update public.app_settings set value = 'true' where key = 'features.ads';
      update public.app_settings set value = '30' where key = 'ads.impression_min_gap_seconds';
      update public.app_settings set value = '3' where key = 'ads.frequency_cap_per_day';
      update public.app_settings set value = '500' where key = 'ads.billing_threshold_cents';
      update public.app_settings set value = '10' where key = 'ads.pacing_burst_pct';
      -- fixtures are brand-new accounts and tiny audiences: relax the 000800 protections (tested in phase2_security.test.sql)
      update public.app_settings set value = '0' where key = 'ads.min_audience';
      update public.app_settings set value = '0' where key = 'ads.min_viewer_age_hours';
    $q$);
    -- advertiser builds the campaign through its RPCs
    perform extensions.dblink_exec('bac_ctl', format($q$select set_config('request.jwt.claims', %L, false); set role authenticated;$q$,
                                                    json_build_object('sub', own, 'role', 'authenticated', 'aal', 'aal1')));
    select x.id into biz from extensions.dblink('bac_ctl', $q$select public.business_create('BA concurrency race', '{}') ->> 'id'$q$) as x(id uuid);
    select x.id into camp from extensions.dblink('bac_ctl', format($q$select public.ad_campaign_save(%L, null,
      '{"name":"race","objective":"awareness","daily_budget_cents":10000,"bid_cents":100000}') ->> 'id'$q$, biz)) as x(id uuid);
    select x.id into ad from extensions.dblink('bac_ctl', format($q$select public.ad_save(%L, null, '{"headline":"Race","url":"/explore"}') ->> 'id'$q$, camp)) as x(id uuid);
    perform * from extensions.dblink('bac_ctl', format($q$select public.ad_submit_for_review(%L)::text$q$, camp)) as x(t text);
    -- staff funds and approves through the audited RPCs
    perform extensions.dblink_exec('bac_ctl', format($q$reset role; select set_config('request.jwt.claims', %L, false); set role authenticated;
      select public.admin_ads_adjust_balance(%L, 'credit', 300, 'concurrency test credit'); select public.admin_ads_review_decide(%L, 'approved', null); reset role;$q$,
      json_build_object('sub', staff, 'role', 'authenticated', 'aal', 'aal2'), biz, ad));
    select a.id into acc from public.ad_accounts a where a.business_id = biz;

    -- worker sessions: w1..w5 are the same viewer (v0), w6..w15 are viewers v1..v9 and va
    for i in 1..15 loop
      worker := 'bac_w' || i;
      perform extensions.dblink_connect(worker, conn);
      claims := json_build_object('sub', case when i <= 5 then '40000000-0000-4000-8001-000000000010'
                                              else '40000000-0000-4000-8001-0000000000' || (case when i = 15 then '20' else (10 + i - 5)::text end) end,
                                  'role', 'authenticated', 'aal', 'aal1')::text;
      perform extensions.dblink_exec(worker, format($q$select set_config('request.jwt.claims', %L, false); set role authenticated;$q$, claims));
    end loop;

    for state in select unnest(array['same viewer', 'many viewers']) loop
      perform extensions.dblink_connect('bac_lock', conn);
      perform extensions.dblink_exec('bac_lock', format('begin; select 1 from public.ad_accounts where id = %L for update; set local application_name = %L;', acc, 'bac_lock'));
      for i in (case when state = 'same viewer' then 1 else 6 end)..(case when state = 'same viewer' then 5 else 15 end) loop
        perform extensions.dblink_send_query('bac_w' || i, format('select public.record_ad_impression(%L::uuid)', ad));
      end loop;
      -- every session must be queued behind the held row (otherwise this would not be a real race)
      for i in 1..100 loop
        perform pg_stat_clear_snapshot();                                     -- pg_stat_activity is cached per transaction otherwise
        select count(*) into waiting from pg_stat_activity a where a.wait_event_type in ('Lock', 'LWLock') and a.query like 'select public.record_ad_impression(%';
        exit when waiting >= (case when state = 'same viewer' then 5 else 10 end);
        perform pg_sleep(0.05);
      end loop;
      perform pg_temp.check(format('concurrency (%s): the sessions really ran in parallel and queued on the account', state),
                            waiting = (case when state = 'same viewer' then 5 else 10 end), format('%s waiting', waiting));
      perform extensions.dblink_exec('bac_lock', 'commit');
      perform extensions.dblink_disconnect('bac_lock');
      served := 0;
      for i in (case when state = 'same viewer' then 1 else 6 end)..(case when state = 'same viewer' then 5 else 15 end) loop
        select x.ok into ok from extensions.dblink_get_result('bac_w' || i) as x(ok boolean);
        perform * from extensions.dblink_get_result('bac_w' || i) as x(ok boolean);
        served := served + coalesce(ok, false)::int;
      end loop;
      if state = 'same viewer' then
        perform pg_temp.check('concurrency: 5 parallel replays by one viewer are counted once', served = 1, format('%s counted', served));
      else
        perform pg_temp.check('concurrency: 10 viewers in parallel against $2.00 → exactly 2 paid impressions', served = 2, format('%s served', served));
      end if;
    end loop;

    select a.balance_cents || '/' || a.unbilled_mc || '/' || a.spent_mc || '/' || c.impressions || '/' || (select count(*) from public.ad_impressions i where i.campaign_id = c.id)
      into state from public.ad_accounts a join public.ad_campaigns c on c.account_id = a.id where c.id = camp;
    perform pg_temp.check('concurrency: accrued exactly the balance (300 cents), counters equal the impression rows', state = '300/300000/300000/3/3', state);
    perform extensions.dblink_exec('bac_ctl', format($q$select set_config('request.jwt.claims', %L, false); set role authenticated; select public.business_billing(%L); reset role;$q$,
                                                    json_build_object('sub', own, 'role', 'authenticated', 'aal', 'aal1'), biz));
    select string_agg(l.kind || ':' || l.amount_cents || ':' || l.balance_after_cents, ',' order by l.id) into ledger from public.ad_ledger l where l.business_id = biz;
    perform pg_temp.check('concurrency: settlement posts one charge equal to the balance; the ledger ends at 0, never below',
                          ledger = 'credit:300:300,charge:-300:0', ledger);
    perform extensions.dblink_exec('bac_ctl', format($q$select set_config('request.jwt.claims', %L, false); set role authenticated;$q$,
                                                    json_build_object('sub', '40000000-0000-4000-8001-000000000021', 'role', 'authenticated', 'aal', 'aal1')));
    select x.ok into ok from extensions.dblink('bac_ctl', format('select public.record_ad_impression(%L::uuid)', ad)) as x(ok boolean);
    select x.n into waiting from extensions.dblink('bac_ctl', format($q$select count(*) from jsonb_array_elements(public.get_feed_ads(5)) e where e ->> 'ad_id' = %L$q$, ad)) as x(n int);
    perform pg_temp.check('concurrency: an exhausted account serves nothing more to a fresh viewer', ok is false and waiting = 0, format('%s / %s ads', ok, waiting));
  exception when others then
    get stacked diagnostics state = message_text;
    perform pg_temp.check('concurrency section ran to the end', false, state);
  end;
  -- always: restore settings, drop every committed fixture, close sessions
  perform extensions.dblink_exec('bac_ctl', 'reset role');
  perform extensions.dblink_exec('bac_ctl', format($q$update public.app_settings s set value = o.value from jsonb_each(%L::jsonb) o where s.key = o.key$q$, old));
  perform extensions.dblink_exec('bac_ctl', pg_temp.conc_cleanup());
  foreach worker in array (select coalesce(array_agg(c), '{}') from unnest(extensions.dblink_get_connections()) c) loop
    perform extensions.dblink_disconnect(worker);
  end loop;
end $conc$;
do $$ begin if not (select had from t_conc_ext) then drop extension dblink; end if; end $$;
drop table t_conc_ext;

begin;

-- ── fixtures ────────────────────────────────────────────────────────────
-- 1 owner · 2 admin · 3 advertiser · 4 analyst · 5 finance · 6 rival owner · 7-9,b viewers · a staff admin · c moderator · d analyst (staff) · e support
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('40000000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated',
       'ba_' || h || '@x.test', '', now(), '{"provider":"email"}', json_build_object('handle', 'ba_' || h)::jsonb, now(), now()
  from (values ('1','owner'), ('2','admin'), ('3','advertiser'), ('4','analyst'), ('5','finance'), ('6','rival'), ('7','viewer1'), ('8','viewer2'),
               ('9','viewer3'), ('a','staff'), ('b','viewer4'), ('c','mod'), ('d','sanalyst'), ('e','support')) v(n, h);
update public.profiles set onboarding_complete = true, is_test = true where id::text like '40000000-0000-4000-8000-00000000000%';
update public.profiles set species = 'pleiadian', location = 'Lisbon, Portugal' where id = '40000000-0000-4000-8000-000000000007';
update public.profiles set species = 'sirian' where id = '40000000-0000-4000-8000-000000000008';
insert into public.user_roles (user_id, role) values ('40000000-0000-4000-8000-00000000000a', 'admin'), ('40000000-0000-4000-8000-00000000000c', 'moderator'),
  ('40000000-0000-4000-8000-00000000000d', 'analyst'), ('40000000-0000-4000-8000-00000000000e', 'support');
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
select gen_random_uuid(), u.id, 'ba-test', 'totp', 'verified', now(), now() from auth.users u where u.email in ('ba_staff@x.test', 'ba_mod@x.test', 'ba_sanalyst@x.test', 'ba_support@x.test');
insert into private.staff_factor_approvals (factor_id, user_id)
select f.id, f.user_id from auth.mfa_factors f where f.friendly_name = 'ba-test' on conflict do nothing;
update public.app_settings set value = 'true' where key = 'security.require_staff_mfa';
update public.app_settings set value = 'true' where key = 'features.ads';
-- neutral delivery settings; individual sections change them
update public.app_settings set value = '0' where key = 'ads.impression_min_gap_seconds';
update public.app_settings set value = '100' where key = 'ads.pacing_burst_pct';
update public.app_settings set value = '3' where key = 'ads.frequency_cap_per_day';
update public.app_settings set value = '0' where key = 'ads.min_audience';
update public.app_settings set value = '0' where key = 'ads.min_viewer_age_hours';
update public.app_settings set value = '100000' where key = 'ads.billing_threshold_cents';
-- other campaigns in a shared dev database must not interfere with "what is served"
update public.ad_campaigns set status = 'paused' where status = 'active';

create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated;

-- ── 1. onboarding + team ───────────────────────────────────────────────
select pg_temp.as_anon();
select pg_temp.must_fail('anon cannot create a business', $$select public.business_create('Anon Co')$$, 'permission denied');
select pg_temp.must_fail('anon cannot ask for sponsored cards', $$select public.get_feed_ads()$$, 'permission denied');

select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
insert into ids select 'b1', (public.business_create('Starlight Tea', '{"billing_email":"billing@starlight.test","legal_name":"Starlight Tea Ltd"}') ->> 'id')::uuid;
select pg_temp.must_fail('business name is validated', $$select public.business_create(' ')$$, '2–80');
select pg_temp.must_fail('billing email is validated', $$select public.business_create('Bad Mail', '{"billing_email":"nope"}')$$, 'valid billing email');
select pg_temp.check('creator becomes owner and an ad account with zero balance exists',
  (select (j ->> 'role') = 'owner' and (j -> 'account' ->> 'balance_cents')::int = 0 and (j ->> 'has_funds') = 'false'
     from public.business_get((select v from ids where k = 'b1')) j));
select public.business_invite((select v from ids where k = 'b1'), '@ba_admin', 'admin');
select public.business_invite((select v from ids where k = 'b1'), 'ba_advertiser', 'advertiser');
select public.business_invite((select v from ids where k = 'b1'), 'ba_analyst', 'analyst');
select public.business_invite((select v from ids where k = 'b1'), 'ba_finance', 'finance');
select public.business_invite((select v from ids where k = 'b1'), 'ba_viewer4', 'analyst');
select pg_temp.must_fail('unknown handles cannot be invited', $$select public.business_invite((select v from ids where k = 'b1'), 'no_such_being_zz', 'analyst')$$, 'no being with that handle');
select pg_temp.must_fail('unknown roles cannot be granted', $$select public.business_invite((select v from ids where k = 'b1'), 'ba_viewer1', 'root')$$, 'cannot grant');

select pg_temp.as_user('40000000-0000-4000-8000-000000000006');
insert into ids select 'b2', (public.business_create('Rival Corp') ->> 'id')::uuid;
select pg_temp.must_fail('outsider cannot invite into another business', $$select public.business_invite((select v from ids where k = 'b1'), 'ba_rival', 'owner')$$, 'business not found');
select pg_temp.must_fail('outsider cannot accept someone else''s invitation',
  $$select public.business_invitation_respond((select id from public.business_invitations limit 1), true)$$, 'invitation not found');
select pg_temp.check('outsider sees no invitations of another business', (select count(*) = 0 from public.business_invitations));

do $$
declare u text; i uuid;
begin
  foreach u in array array['2', '3', '4', '5'] loop
    perform pg_temp.as_user(('40000000-0000-4000-8000-00000000000' || u)::uuid);
    select (x ->> 'id')::uuid into i from jsonb_array_elements(public.my_businesses() -> 'invitations') x;
    perform public.business_invitation_respond(i, true);
  end loop;
  perform pg_temp.as_user('40000000-0000-4000-8000-00000000000b');
  select (x ->> 'id')::uuid into i from jsonb_array_elements(public.my_businesses() -> 'invitations') x;
  perform public.business_invitation_respond(i, false);
end $$;
select pg_temp.as_owner();
select pg_temp.check('accepted invitations became members with the invited role; the declined one did not',
  (select string_agg(m.role, ',' order by m.role) = 'admin,advertiser,analyst,finance,owner' from public.business_members m where m.business_id = (select v from ids where k = 'b1')));
select pg_temp.check('the invitee was notified', (select count(*) = 5 from public.notifications n where n.type = 'business' and n.payload ->> 'event' = 'invitation'));

select pg_temp.as_user('40000000-0000-4000-8000-000000000002');
select pg_temp.must_fail('admin cannot grant owner', $$select public.business_invite((select v from ids where k = 'b1'), 'ba_viewer1', 'owner')$$, 'cannot grant');
select pg_temp.must_fail('admin cannot demote the owner', $$select public.business_member_set_role((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000001', 'analyst')$$, 'permission denied');
select pg_temp.must_fail('admin cannot remove the owner', $$select public.business_member_remove((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000001')$$, 'only an owner');
select pg_temp.must_fail('admin cannot make themselves owner', $$select public.business_member_set_role((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000002', 'owner')$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('the last owner cannot leave', $$select public.business_member_remove((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000001')$$, 'at least one owner');
select pg_temp.must_fail('the last owner cannot demote themselves', $$select public.business_member_set_role((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000001', 'admin')$$, 'at least one owner');

-- ── 2. permission matrix (5 roles × 7 capabilities, enforced by the RPCs) ─
do $$
declare b uuid := (select v from ids where k = 'b1'); r record; ok boolean; msg text; bad text := ''; n int := 0;
begin
  for r in
    select u.role, u.uid, a.cap, a.sql, (a.allowed @> array[u.role]) as allowed
      from (values ('owner', '40000000-0000-4000-8000-000000000001'::uuid), ('admin', '40000000-0000-4000-8000-000000000002'),
                   ('advertiser', '40000000-0000-4000-8000-000000000003'), ('analyst', '40000000-0000-4000-8000-000000000004'),
                   ('finance', '40000000-0000-4000-8000-000000000005')) u(role, uid)
      cross join (values
        ('view results',      format('select public.business_campaigns(%L), public.business_insights(%L), public.ad_estimate_reach(%L)', b, b, b), array['owner','admin','advertiser','analyst','finance']),
        ('manage campaigns',  format($q$select public.ad_campaign_save(%L, null, '{"name":"m","objective":"awareness","daily_budget_cents":500,"bid_cents":500}')$q$, b), array['owner','admin','advertiser']),
        ('save audiences',    format($q$select public.ad_audience_save(%L, null, 'aud ' || gen_random_uuid(), '{"species":["sirian"]}')$q$, b), array['owner','admin','advertiser']),
        ('view billing',      format('select public.business_billing(%L), public.business_invoice(%L, current_date)', b, b), array['owner','admin','finance']),
        ('manage billing',    format($q$select public.business_set_spend_cap(%L, null), public.business_update(%L, '{"tax_id":"X1"}')$q$, b, b), array['owner','admin','finance']),
        ('manage team',       format($q$select public.business_invite(%L, 'ba_viewer3', 'analyst')$q$, b), array['owner','admin']),
        ('rename business',   format($q$select public.business_update(%L, '{"name":"Starlight Tea"}')$q$, b), array['owner','admin'])
      ) a(cap, sql, allowed)
  loop
    perform pg_temp.as_user(r.uid);
    begin execute r.sql; ok := true; msg := null; exception when others then ok := false; get stacked diagnostics msg = message_text; end;
    n := n + 1;
    if ok <> r.allowed or (not ok and msg !~ 'permission denied') then bad := bad || format('[%s/%s allowed=%s got=%s %s] ', r.role, r.cap, r.allowed, ok, msg); end if;
  end loop;
  perform pg_temp.check(format('permission matrix: %s role × capability checks behave as documented', n), bad = '', nullif(bad, ''));
end $$;
-- RLS says the same for direct reads
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select pg_temp.check('advertiser: RLS hides the ad account, ledger and invoices', (select count(*) = 0 from public.ad_accounts) and (select count(*) = 0 from public.ad_ledger));
select pg_temp.check('advertiser: business_get carries no balance and no billing details',
  (select j -> 'account' = 'null'::jsonb and not (j -> 'business' ? 'billing_email') from public.business_get((select v from ids where k = 'b1')) j));
select pg_temp.as_user('40000000-0000-4000-8000-000000000005');
select pg_temp.check('finance: RLS shows the ad account', (select count(*) = 1 from public.ad_accounts));

-- ── 3. campaign + ads (advertiser), validation ─────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
-- CPM campaign: 100000 cents per 1,000 impressions = 100 cents per impression (makes budgets easy to count)
insert into ids select 'c1', (public.ad_campaign_save((select v from ids where k = 'b1'), null,
  '{"name":"Tea launch","objective":"awareness","daily_budget_cents":300,"lifetime_budget_cents":500,"bid_cents":100000,"targeting":{"species":["pleiadian","sirian"],"hashtags":["#Tea"]}}') ->> 'id')::uuid;
select pg_temp.must_fail('budget is validated', $$select public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"x","objective":"awareness","daily_budget_cents":5,"bid_cents":500}')$$, 'daily budget');
select pg_temp.must_fail('bid floor is enforced', $$select public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"x","objective":"awareness","daily_budget_cents":500,"bid_cents":1}')$$, 'bid must be between');
select pg_temp.must_fail('objective is validated', $$select public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"x","objective":"conversions","daily_budget_cents":500,"bid_cents":500}')$$, 'objective');
select pg_temp.must_fail('unknown lineage in targeting is rejected', $$select public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"x","objective":"awareness","daily_budget_cents":500,"bid_cents":500,"targeting":{"species":["klingon"]}}')$$, 'unknown lineage');
select pg_temp.must_fail('external image URLs are refused (no third-party pixels)',
  $$select public.ad_save((select v from ids where k = 'c1'), null, '{"headline":"h","url":"https://example.com","media_url":"https://tracker.example/p.png"}')$$, 'upload the ad image');
select pg_temp.must_fail('javascript: links are refused', $$select public.ad_save((select v from ids where k = 'c1'), null, '{"headline":"h","url":"javascript:alert(1)"}')$$, 'https://');
select pg_temp.must_fail('protocol-relative links are refused', $$select public.ad_save((select v from ids where k = 'c1'), null, '{"headline":"h","url":"//evil.example"}')$$, 'Alienbook paths');
insert into ids select 'a1', (public.ad_save((select v from ids where k = 'c1'), null, '{"headline":"Tea brewed under the Pleiades","body":"Small-batch blends.","url":"https://example.com/tea","cta_label":"Shop now"}') ->> 'id')::uuid;
select pg_temp.check('a new ad in a draft campaign is a draft', (select review_status = 'draft' from public.ad_creatives where id = (select v from ids where k = 'a1')));
select pg_temp.check('hashtags are normalised', (select hashtags = '{tea}' from public.ad_targeting where campaign_id = (select v from ids where k = 'c1')));
select pg_temp.check('submit sends drafts to review and switches the campaign on',
  (select (j ->> 'status') = 'active' and (j ->> 'submitted')::int = 1 from public.ad_submit_for_review((select v from ids where k = 'c1')) j));

-- ── 4. isolation: the rival business sees and touches nothing ──────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000006');
select pg_temp.check('rival: RLS returns no foreign rows (business, team, campaigns, ads, targeting, audiences, ledger, invoices, stats)',
  (select count(*) from public.businesses where id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.business_members where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_campaigns where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_creatives where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_targeting where campaign_id = (select v from ids where k = 'c1')) = 0
  and (select count(*) from public.ad_audiences where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_ledger where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_invoices where business_id = (select v from ids where k = 'b1')) = 0
  and (select count(*) from public.ad_daily_stats where business_id = (select v from ids where k = 'b1')) = 0);
do $$
declare b uuid := (select v from ids where k = 'b1'); c uuid := (select v from ids where k = 'c1'); a uuid := (select v from ids where k = 'a1');
        b2 uuid := (select v from ids where k = 'b2'); s text; msg text; bad text := ''; n int := 0;
begin
  foreach s in array array[
    format('select public.business_get(%L)', b), format('select public.business_campaigns(%L)', b), format('select public.business_insights(%L)', b),
    format('select public.business_billing(%L)', b), format('select public.business_invoice(%L, current_date)', b), format('select public.business_team(%L)', b),
    format('select public.business_set_spend_cap(%L, 100)', b), format($q$select public.business_update(%L, '{"name":"pwned"}')$q$, b),
    format('select public.ad_campaign_get(%L)', c), format('select public.ad_set_paused(%L, true)', c), format('select public.ad_submit_for_review(%L)', c),
    format('select public.ad_campaign_delete(%L)', c), format('select public.ad_archive(%L)', a),
    format($q$select public.ad_save(%L, null, '{"headline":"x","url":"https://x.example"}')$q$, c),
    format($q$select public.ad_campaign_save(%L, null, '{"name":"x","objective":"awareness","daily_budget_cents":500,"bid_cents":500}')$q$, b),
    format($q$select public.ad_campaign_save(%L, %L, '{"name":"stolen","objective":"awareness","daily_budget_cents":500,"bid_cents":500}')$q$, b2, c),
    format('select public.business_insights(%L, %L)', b2, c),
    format($q$select public.ad_audience_save(%L, null, 'x', '{}')$q$, b), format('select public.ad_estimate_reach(%L)', b),
    format('select public.business_member_remove(%L, %L)', b, '40000000-0000-4000-8000-000000000003'),
    format($q$select public.business_member_set_role(%L, %L, 'owner')$q$, b, '40000000-0000-4000-8000-000000000006')
  ] loop
    n := n + 1;
    begin execute s; bad := bad || '[allowed: ' || s || '] ';
    exception when others then get stacked diagnostics msg = message_text; if msg !~ 'not found' then bad := bad || format('[%s → %s] ', s, msg); end if; end;
  end loop;
  perform pg_temp.check(format('rival: all %s cross-business RPC calls answer "not found"', n), bad = '', nullif(bad, ''));
end $$;

-- ── 5. bypass attempts on money and approval ───────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('owner cannot forge a ledger credit', $$insert into public.ad_ledger (business_id, account_id, kind, amount_cents, balance_after_cents, description)
  select business_id, id, 'credit', 100000, 100000, 'free money' from public.ad_accounts$$, 'permission denied');
select pg_temp.must_fail('owner cannot set the balance', $$update public.ad_accounts set balance_cents = 100000$$, 'permission denied');
select pg_temp.must_fail('owner cannot approve an ad directly', $$update public.ad_creatives set review_status = 'approved'$$, 'permission denied');
select pg_temp.must_fail('owner cannot change counters or status directly', $$update public.ad_campaigns set status = 'active', impressions = 1000000, spent_mc = 0$$, 'permission denied');
select pg_temp.must_fail('owner cannot insert impressions', $$insert into public.ad_impressions (campaign_id, viewer_id) select id, 'x' from public.ad_campaigns$$, 'permission denied');
select pg_temp.must_fail('owner cannot read raw impressions (viewer ids)', $$select count(*) from public.ad_impressions$$, 'permission denied');
select pg_temp.must_fail('owner cannot read raw clicks', $$select count(*) from public.ad_clicks$$, 'permission denied');
select pg_temp.must_fail('owner cannot write daily stats', $$update public.ad_daily_stats set impressions = 5$$, 'permission denied');
select pg_temp.must_fail('owner cannot create an invoice', $$insert into public.ad_invoices (business_id, number, period_start, period_end, opening_balance_cents, closing_balance_cents)
  select id, 'AB-1', current_date, current_date, 0, 0 from public.businesses$$, 'permission denied');
select pg_temp.must_fail('owner cannot join another business directly', $$insert into public.business_members (business_id, user_id, role) values ((select v from ids where k = 'b2'), '40000000-0000-4000-8000-000000000001', 'owner')$$, 'permission denied');
select pg_temp.must_fail('owner cannot call the staff credit RPC', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 5000, 'self service')$$, 'permission denied');
select pg_temp.must_fail('owner cannot call the staff review RPC', $$select public.admin_ads_review_decide((select v from ids where k = 'a1'), 'approved', null)$$, 'permission denied');
select pg_temp.check('legacy fraud-prone and unaudited functions are gone',
  to_regprocedure('public.serve_ads(text,text,integer)') is null and to_regprocedure('public.record_ad_impression(uuid,uuid,text)') is null
  and to_regprocedure('public.record_ad_click(uuid,uuid,text)') is null and to_regprocedure('public.record_ad_conversion(uuid,uuid,text,bigint)') is null
  and to_regprocedure('public.admin_review_campaign(uuid,text,text)') is null and to_regprocedure('public.ad_review_decide(uuid,text,text)') is null);
select pg_temp.as_owner();
select pg_temp.check('no ad function is executable by anon', (select count(*) = 0 from pg_proc p where p.pronamespace = 'public'::regnamespace
  and (p.proname ~ '^(business_|admin_ads_|ad_|record_ad_|get_feed_ads|my_businesses|is_business_member)') and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.check('every new table has RLS enabled', (select bool_and(c.relrowsecurity) from pg_class c where c.relnamespace = 'public'::regnamespace
  and c.relname in ('businesses','business_members','business_invitations','ad_audiences','ad_ledger','ad_invoices','ad_invoice_lines','ad_daily_stats','ad_hidden','ad_reports')));

-- ── 6. no delivery without approval, without funds ─────────────────────
-- viewer1 (pleiadian) needs the #tea interest to match the audience
insert into public.transmissions (id, author_id, content) values ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000007', 'my favourite #tea');
insert into public.transmission_hashtags (transmission_id, tag, created_at) values ('41000000-0000-4000-8000-000000000001', 'tea', now()) on conflict do nothing;
insert into public.transmissions (id, author_id, content) values ('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000008', 'sirian #tea');
insert into public.transmission_hashtags (transmission_id, tag, created_at) values ('41000000-0000-4000-8000-000000000002', 'tea', now()) on conflict do nothing;
-- staff credit first, so the only missing piece is the approval
select pg_temp.as_user('40000000-0000-4000-8000-00000000000c', 'aal2');
select pg_temp.must_fail('moderator cannot grant credit', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 5000, 'promo')$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal1');
select pg_temp.must_fail('staff without MFA cannot grant credit', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 5000, 'promo')$$, 'mfa_required');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select pg_temp.must_fail('credit needs a reason', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 5000, ' ')$$, 'reason');
select pg_temp.must_fail('credit cannot be negative', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', -5, 'oops')$$, 'positive');
select pg_temp.must_fail('an adjustment cannot make the balance negative', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'adjustment', -5, 'claw back')$$, 'insufficient balance');
select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 250, 'launch promo');

select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('funded but unapproved: nothing is served', public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.check('funded but unapproved: an impression cannot be recorded', not public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.check('funded but unapproved: a click cannot be recorded', (public.record_ad_click((select v from ids where k = 'a1')) ->> 'ok') = 'false');

select pg_temp.as_user('40000000-0000-4000-8000-00000000000d', 'aal2');
select pg_temp.must_fail('analyst (staff) cannot review ads', $$select public.admin_ads_review_decide((select v from ids where k = 'a1'), 'approved', null)$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000c', 'aal2');
select pg_temp.must_fail('rejecting needs a reason', $$select public.admin_ads_review_decide((select v from ids where k = 'a1'), 'rejected', null)$$, 'reason');
select pg_temp.check('the review queue lists the pending ad with its campaign and audience',
  (select (j -> 'counts' ->> 'pending')::int >= 1 and j -> 'items' @> format('[{"id":"%s"}]', (select v from ids where k = 'a1'))::jsonb from public.admin_ads_review_queue('pending') j));
select public.admin_ads_review_decide((select v from ids where k = 'a1'), 'approved', null);
select pg_temp.must_fail('an approved ad cannot be approved twice', $$select public.admin_ads_review_decide((select v from ids where k = 'a1'), 'approved', null)$$, 'cannot be approved');
select pg_temp.as_owner();
select pg_temp.check('review decision and credit are in the audit log with the acting staff member',
  (select count(*) = 1 from public.admin_audit_log where action = 'ad_review_approved' and target_id = (select v::text from ids where k = 'a1') and actor_id = '40000000-0000-4000-8000-00000000000c')
  and (select count(*) = 1 from public.admin_audit_log where action = 'ad_balance_credit' and target_id = (select v::text from ids where k = 'b1') and actor_id = '40000000-0000-4000-8000-00000000000a'));
select pg_temp.check('the team was told about the approval and the credit',
  (select count(*) from public.notifications where type = 'business' and payload ->> 'event' = 'ad_review' and user_id = '40000000-0000-4000-8000-000000000003') = 1
  and (select count(*) from public.notifications where type = 'business' and payload ->> 'event' = 'balance' and user_id = '40000000-0000-4000-8000-000000000005') = 1
  and (select count(*) from public.notifications where type = 'business' and payload ->> 'event' = 'balance' and user_id = '40000000-0000-4000-8000-000000000003') = 0);

-- ── 7. delivery: targeting, team exclusion, frequency cap, dedupe ──────
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('approved + funded + matching audience: the ad is served with the advertiser name',
  (select jsonb_array_length(j) = 1 and j -> 0 ->> 'advertiser' = 'Starlight Tea' and j -> 0 ->> 'ad_id' = (select v::text from ids where k = 'a1') from public.get_feed_ads(3) j));
select pg_temp.check('"why am I seeing this" lists only reasons true for the viewer',
  (select j -> 'reasons' @> '["Your lineage is Pleiadian", "You recently posted with #tea"]'::jsonb from public.ad_why((select v from ids where k = 'a1')) j));
-- a followers-only post neither targets nor explains an ad: the hashtag reason uses the targeting predicate (20261201000200)
select pg_temp.as_owner();
insert into public.transmissions (id, author_id, content, visibility) values ('41000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000007', 'only for my followers #matcha', 'followers');
update public.ad_targeting set hashtags = '{matcha}' where campaign_id = (select v from ids where k = 'c1');
select pg_temp.check('a hashtag used only in a followers-only post does not make the viewer targetable', not private.ad_public_hashtag_user('40000000-0000-4000-8000-000000000007', array['matcha']));
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('…and "why" never cites it as a reason',
  (select not (j -> 'reasons' @> '["You recently posted with #matcha"]'::jsonb) and j -> 'reasons' @> '["Your lineage is Pleiadian"]'::jsonb from public.ad_why((select v from ids where k = 'a1')) j));
select pg_temp.as_owner();
update public.ad_targeting set hashtags = '{tea}' where campaign_id = (select v from ids where k = 'c1');
delete from public.transmissions where id = '41000000-0000-4000-8000-000000000003';
select pg_temp.as_user('40000000-0000-4000-8000-000000000009');
select pg_temp.check('a being outside the audience is not served', public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.check('…and cannot record an impression for an ad it is not eligible for', not public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select pg_temp.check('the advertiser''s own team is never served', public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.check('…cannot record impressions on its own ad', not public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.check('…and self-clicks are ignored', (public.record_ad_click((select v from ids where k = 'a1')) ->> 'ok') = 'false');

select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('a click without an impression does not count', (public.record_ad_click((select v from ids where k = 'a1')) ->> 'ok') = 'false');

-- duplicate render inside the minimum gap is ignored
select pg_temp.as_owner();
update public.app_settings set value = '30' where key = 'ads.impression_min_gap_seconds';
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('first impression is recorded', public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.check('an immediate repeat (re-render, refresh, replay) is not', not public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_owner();
update public.app_settings set value = '0' where key = 'ads.impression_min_gap_seconds';
select pg_temp.check('one impression = 100 cents accrued, balance untouched until settlement',
  (select a.unbilled_mc = 100000 and a.balance_cents = 250 and c.impressions = 1 and c.reach = 1 and c.spent_mc = 100000
     from public.ad_accounts a join public.ad_campaigns c on c.account_id = a.id where c.id = (select v from ids where k = 'c1')));

-- ── 8. no negative balance, daily budget, lifetime budget ──────────────
-- balance 250 cents, 100 cents per impression: the 2nd fits, a 3rd would overdraw
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('second viewer: impression recorded (200 of 250 cents used)', public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('a third impression would overdraw the balance: refused and no longer served',
  not public.record_ad_impression((select v from ids where k = 'a1')) and public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('the advertiser sees why: no_funds', (select x ->> 'delivery' = 'no_funds' from jsonb_array_elements(public.business_campaigns((select v from ids where k = 'b1'))) x where x ->> 'id' = (select v::text from ids where k = 'c1')));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 5000, 'top up for tests');
-- daily budget 300 cents → the 3rd impression of the day fits, a 4th does not
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('with funds again: third impression of the day is recorded', public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('daily budget reached: refused and not served', not public.record_ad_impression((select v from ids where k = 'a1')) and public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('the advertiser sees why: daily_budget', (select x ->> 'delivery' = 'daily_budget' from jsonb_array_elements(public.business_campaigns((select v from ids where k = 'b1'))) x where x ->> 'id' = (select v::text from ids where k = 'c1')));
-- next day: the daily counter starts again; lifetime budget (500) allows two more
select pg_temp.as_owner();
update public.ad_campaigns set spent_day = spent_day - 1 where id = (select v from ids where k = 'c1');
update public.ad_impressions set created_at = created_at - interval '1 day', day = day - 1 where campaign_id = (select v from ids where k = 'c1');
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('new day: delivery resumes', public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('5th impression reaches the lifetime budget', public.record_ad_impression((select v from ids where k = 'a1')));
select pg_temp.as_owner();
update public.ad_campaigns set daily_budget_cents = 10000 where id = (select v from ids where k = 'c1');   -- only the lifetime budget may stop it now
update public.ad_impressions set created_at = created_at - interval '1 day' where campaign_id = (select v from ids where k = 'c1');
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('lifetime budget spent: refused, not served', not public.record_ad_impression((select v from ids where k = 'a1')) and public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.as_owner();
select pg_temp.check('campaign spent exactly its lifetime budget (500 cents), never more',
  (select spent_mc = 500000 and impressions = 5 and reach = 2 from public.ad_campaigns where id = (select v from ids where k = 'c1')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000004');
select pg_temp.check('analyst sees completed + results from the rollup',
  (select j -> 'campaign' ->> 'delivery' = 'completed' and (j -> 'ads' -> 0 ->> 'impressions')::int = 5 from public.ad_campaign_get((select v from ids where k = 'c1')) j)
  and (select sum((x ->> 'impressions')::int) = 5 and sum((x ->> 'spend_cents')::numeric) = 500 from jsonb_array_elements(public.business_insights((select v from ids where k = 'b1'), (select v from ids where k = 'c1'), 7) -> 'series') x));

-- ── 9. frequency cap + inflation + CPC clicks ──────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000002');
-- traffic campaign: 40 cents per click, impressions are free; everyone is in the audience
insert into ids select 'c2', (public.ad_campaign_save((select v from ids where k = 'b1'), null,
  '{"name":"Tea clicks","objective":"traffic","daily_budget_cents":1000,"bid_cents":40}') ->> 'id')::uuid;
insert into ids select 'a2', (public.ad_save((select v from ids where k = 'c2'), null, '{"headline":"Visit the tea house","url":"/explore"}') ->> 'id')::uuid;
select public.ad_submit_for_review((select v from ids where k = 'c2'));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_review_decide((select v from ids where k = 'a2'), 'approved', null);
select pg_temp.as_user('40000000-0000-4000-8000-000000000009');
select pg_temp.check('frequency cap: 10 impression calls by one viewer count 3 times (cap = 3/day)',
  (select count(*) filter (where ok) = 3 from (select public.record_ad_impression((select v from ids where k = 'a2')) ok from generate_series(1, 10)) s));
select pg_temp.check('capped viewer is no longer served that campaign', public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.check('first click counts', (public.record_ad_click((select v from ids where k = 'a2')) ->> 'counted') = 'true');
select pg_temp.check('repeat clicks the same day do not count', (select bool_and((j ->> 'counted') = 'false') from (select public.record_ad_click((select v from ids where k = 'a2')) j from generate_series(1, 5)) s));
select pg_temp.as_owner();
select pg_temp.check('exactly one billable click (40 cents) despite 6 attempts; impressions on a CPC campaign are free',
  (select clicks = 1 and impressions = 3 and spent_mc = 40000 from public.ad_campaigns where id = (select v from ids where k = 'c2'))
  and (select count(*) filter (where billable) = 1 and count(*) filter (where not billable and invalid_reason = 'duplicate') = 5 from public.ad_clicks where campaign_id = (select v from ids where k = 'c2')));
update public.app_settings set value = '2' where key = 'limits.ad_clicks_per_hour';
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select public.record_ad_impression((select v from ids where k = 'a2'));
select pg_temp.as_owner();
insert into public.ad_clicks (campaign_id, viewer_id, user_id, billable, invalid_reason)
select (select v from ids where k = 'c1'), 'x', '40000000-0000-4000-8000-000000000007', false, 'duplicate' from generate_series(1, 2);
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('click rate limit: a viewer over the hourly limit is ignored', (public.record_ad_click((select v from ids where k = 'a2')) ->> 'ok') = 'false');
select pg_temp.as_owner();
update public.app_settings set value = '20' where key = 'limits.ad_clicks_per_hour';
update public.app_settings set value = '1' where key = 'limits.ad_impressions_per_hour';
select pg_temp.as_user('40000000-0000-4000-8000-000000000007');
select pg_temp.check('impression rate limit: a viewer over the hourly limit is ignored', not public.record_ad_impression((select v from ids where k = 'a2')));
select pg_temp.as_owner();
update public.app_settings set value = '120' where key = 'limits.ad_impressions_per_hour';

-- ── 10. pacing ──────────────────────────────────────────────────────────
select pg_temp.check('pacing: half the day → half the budget (+burst)',
  private.ad_pacing_allowance_mc(1000, '2026-06-01 12:00+00', '2026-05-01 00:00+00', 0) = 500000
  and private.ad_pacing_allowance_mc(1000, '2026-06-01 12:00+00', '2026-05-01 00:00+00', 10) = 600000
  and private.ad_pacing_allowance_mc(1000, '2026-06-01 00:00+00', null, 10) = 100000
  and private.ad_pacing_allowance_mc(1000, '2026-06-01 23:59:59+00', null, 10) = 1000000);
select pg_temp.check('pacing: a campaign that starts mid-day spreads over the rest of that day',
  private.ad_pacing_allowance_mc(1000, '2026-06-01 18:00+00', '2026-06-01 12:00+00', 0) = 500000);
-- a campaign that starts "now" with no burst may spend one billable unit, not its whole daily budget
update public.app_settings set value = '0' where key = 'ads.pacing_burst_pct';
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
insert into ids select 'c3', (public.ad_campaign_save((select v from ids where k = 'b1'), null,
  '{"name":"Paced","objective":"awareness","daily_budget_cents":5000,"bid_cents":100000}') ->> 'id')::uuid;
insert into ids select 'a3', (public.ad_save((select v from ids where k = 'c3'), null, '{"headline":"Paced ad","url":"/explore"}') ->> 'id')::uuid;
select public.ad_submit_for_review((select v from ids where k = 'c3'));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_review_decide((select v from ids where k = 'a3'), 'approved', null);
select pg_temp.as_owner();
update public.ad_campaigns set start_date = now() where id = (select v from ids where k = 'c3');
select pg_temp.as_user('40000000-0000-4000-8000-000000000009');
select pg_temp.check('pacing: first unit is delivered', public.record_ad_impression((select v from ids where k = 'a3')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('pacing: the daily budget (5000) is not burned at once — the next impression waits',
  not public.record_ad_impression((select v from ids where k = 'a3')) and not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb));
select pg_temp.as_owner();
update public.app_settings set value = '100' where key = 'ads.pacing_burst_pct';

-- ── 11. edits need re-review; pause; hide; report; reject ──────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('before the edit the paced ad is served', public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb);
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select pg_temp.check('editing an approved ad sends it back to review',
  (select (j ->> 'review_status') = 'pending' from public.ad_save((select v from ids where k = 'c3'), (select v from ids where k = 'a3'), '{"headline":"Totally different claim","url":"https://example.com/other"}') j));
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('the edited ad is not served and cannot record impressions until re-approved',
  not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb) and not public.record_ad_impression((select v from ids where k = 'a3')));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000c', 'aal2');
select public.admin_ads_review_decide((select v from ids where k = 'a3'), 'rejected', 'Unverifiable claim');
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select pg_temp.check('rejection reason is shown to the advertiser and the campaign reads "rejected"',
  (select j -> 'ads' -> 0 ->> 'rejection_reason' = 'Unverifiable claim' and j -> 'campaign' ->> 'delivery' = 'rejected' from public.ad_campaign_get((select v from ids where k = 'c3')) j));
select pg_temp.check('fixing a rejected ad re-queues it', (select (j ->> 'review_status') = 'pending' from public.ad_save((select v from ids where k = 'c3'), (select v from ids where k = 'a3'), '{"headline":"Paced ad","url":"/explore"}') j));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_review_decide((select v from ids where k = 'a3'), 'approved', null);
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select public.ad_set_paused((select v from ids where k = 'c3'), true);
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('paused: not served, impressions refused', not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb)
  and not public.record_ad_impression((select v from ids where k = 'a3')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000004');
select pg_temp.must_fail('analyst cannot resume a campaign', $$select public.ad_set_paused((select v from ids where k = 'c3'), false)$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select public.ad_set_paused((select v from ids where k = 'c3'), false);
select pg_temp.as_user('40000000-0000-4000-8000-000000000008');
select pg_temp.check('resumed: served again', public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb);
select public.ad_hide((select v from ids where k = 'a3'));
select pg_temp.check('hidden by the viewer: not served to them again', not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000b');
select public.ad_report((select v from ids where k = 'a3'), 'scam', 'looks fishy');
select pg_temp.check('reported: hidden for the reporter', not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb));
select pg_temp.must_fail('viewers cannot read ad reports', $$select count(*) from public.ad_reports$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000c', 'aal2');
select pg_temp.check('staff see the report', (select jsonb_array_length(j) = 1 and j -> 0 ->> 'reason' = 'scam' from public.admin_ads_reports('open') j));
select public.admin_ads_report_resolve((select (j -> 0 ->> 'id')::uuid from public.admin_ads_reports('open') j), 'reject_ad', 'Confirmed scam');
select pg_temp.as_user('40000000-0000-4000-8000-000000000009');
select pg_temp.check('taken down after the report: no longer served to anyone', not (public.get_feed_ads(3) @> format('[{"ad_id":"%s"}]', (select v from ids where k = 'a3'))::jsonb));

-- ── 12. spend cap + suspended business ─────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000005');
select public.business_set_spend_cap((select v from ids where k = 'b1'), 100);             -- already spent more than $1
select pg_temp.as_user('40000000-0000-4000-8000-00000000000b');
select pg_temp.check('account spend cap reached: nothing from this business is served', public.get_feed_ads(3) = '[]'::jsonb);
select pg_temp.as_user('40000000-0000-4000-8000-000000000005');
select public.business_set_spend_cap((select v from ids where k = 'b1'), null);
select pg_temp.as_user('40000000-0000-4000-8000-00000000000b');
select pg_temp.check('cap removed: served again', jsonb_array_length(public.get_feed_ads(3)) = 1);
select pg_temp.as_user('40000000-0000-4000-8000-00000000000c', 'aal2');
select pg_temp.must_fail('moderator cannot suspend a business', $$select public.admin_ads_set_business_status((select v from ids where k = 'b1'), 'suspended', 'policy')$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_set_business_status((select v from ids where k = 'b1'), 'suspended', 'Repeated policy violations');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000b');
select pg_temp.check('suspended business: nothing is served, impressions refused', public.get_feed_ads(3) = '[]'::jsonb and not public.record_ad_impression((select v from ids where k = 'a2')));
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('suspended business: the owner cannot create campaigns', $$select public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"x","objective":"awareness","daily_budget_cents":500,"bid_cents":500}')$$, 'suspended');
select pg_temp.check('suspended business: the owner still sees the reason and the billing',
  (select j -> 'business' ->> 'status_reason' = 'Repeated policy violations' from public.business_get((select v from ids where k = 'b1')) j)
  and public.business_billing((select v from ids where k = 'b1')) is not null);
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_set_business_status((select v from ids where k = 'b1'), 'active', null);

-- ── 13. ledger, settlement, invoices ───────────────────────────────────
-- delivered so far: c1 500 cents, c2 40 cents, c3 100 cents. Credits: 250 + 5000.
select pg_temp.as_user('40000000-0000-4000-8000-000000000005');
select pg_temp.check('billing: accrued delivery is posted; balance = credits − charges; nothing pending',
  (select (j ->> 'balance_cents')::int = 5250 - 640 and (j ->> 'pending_cents')::numeric = 0 and (j ->> 'spent_cents')::numeric = 640
          and (j ->> 'payment_provider_connected') = 'false' from public.business_billing((select v from ids where k = 'b1')) j));
select pg_temp.check('ledger: 2 credits + 4 charges (c1 was settled twice), signed amounts, running balance ends at the account balance',
  (select count(*) filter (where kind = 'credit') = 2 and count(*) filter (where kind = 'charge') = 4 and sum(amount_cents) = 4610
          and (array_agg(balance_after_cents order by id desc))[1] = 4610 from public.ad_ledger));
select pg_temp.check('ledger chain: every row continues the previous balance',
  (select bool_and(balance_after_cents = prev + amount_cents) from (select l.amount_cents, l.balance_after_cents, coalesce(lag(l.balance_after_cents) over (order by l.id), 0) prev from public.ad_ledger l) s));
select pg_temp.must_fail('the ledger does not expose which staff member posted an entry', $$select created_by from public.ad_ledger$$, 'permission denied');
select pg_temp.check('open statement for this month lists a line per campaign that matches the charges',
  (select j ->> 'status' = 'open' and j ->> 'number' is null and (j ->> 'charges_cents')::int = 640 and jsonb_array_length(j -> 'lines') = 3
          and (j ->> 'closing_balance_cents')::int = 4610 from public.business_invoice((select v from ids where k = 'b1'), current_date) j));
select pg_temp.as_owner();
select pg_temp.must_fail('ledger rows cannot be updated, even by the database owner', $$update public.ad_ledger set amount_cents = 1$$, 'append-only');
select pg_temp.must_fail('ledger rows cannot be deleted', $$delete from public.ad_ledger$$, 'append-only');
select pg_temp.must_fail('the ledger cannot be truncated', $$truncate public.ad_ledger$$, 'append-only');
select pg_temp.must_fail('a row that breaks the balance chain is refused', $$insert into public.ad_ledger (business_id, account_id, kind, amount_cents, balance_after_cents, description)
  select business_id, id, 'credit', 100, 999999, 'forged' from public.ad_accounts where business_id = (select v from ids where k = 'b1')$$, 'chain broken');
select pg_temp.must_fail('the account can never hold less than it has accrued', $$update public.ad_accounts set balance_cents = -1 where business_id = (select v from ids where k = 'b1')$$, 'ad_accounts_funds_check');
-- close the month: a numbered, frozen invoice
select private.ad_issue_invoices((select v from ids where k = 'b1'), (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date);
select pg_temp.check('issuing twice does not create a second invoice',
  private.ad_issue_invoices((select v from ids where k = 'b1'), (date_trunc('month', now() at time zone 'utc') + interval '1 month')::date) = 0);
select pg_temp.must_fail('issued invoices are immutable', $$update public.ad_invoices set charges_cents = 0$$, 'append-only');
select pg_temp.must_fail('invoice lines are immutable', $$delete from public.ad_invoice_lines$$, 'append-only');
select pg_temp.as_user('40000000-0000-4000-8000-000000000005');
select pg_temp.check('invoice: numbered AB-YYYYMM-NNNNNN, totals and lines equal the ledger charges, bill-to snapshot kept',
  (select j ->> 'status' = 'issued' and j ->> 'number' ~ '^AB-\d{6}-\d{6}$' and (j ->> 'charges_cents')::int = 640 and (j ->> 'credits_cents')::int = 5250
          and (select sum((l ->> 'amount_cents')::int) from jsonb_array_elements(j -> 'lines') l) = 640 and j -> 'bill_to' ->> 'legal_name' = 'Starlight Tea Ltd'
     from public.business_invoice((select v from ids where k = 'b1'), current_date) j));
select pg_temp.as_user('40000000-0000-4000-8000-000000000006');
select pg_temp.check('rival still sees no ledger, invoices or lines after all this', (select count(*) = 0 from public.ad_ledger) and (select count(*) = 0 from public.ad_invoices) and (select count(*) = 0 from public.ad_invoice_lines));
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'refund', 40, 'invalid click reported by advertiser');
select pg_temp.as_owner();
select pg_temp.check('refund is a positive ledger row and raises the balance', (select balance_cents = 4650 from public.ad_accounts where business_id = (select v from ids where k = 'b1')));

-- ── 14. staff read permissions ─────────────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-00000000000d', 'aal2');
select pg_temp.check('analyst: admin_ads_stats has the agreed keys',
  (select j ?& array['spend_today_cents', 'spend_7d_cents', 'pending_review', 'active_campaigns', 'active_businesses', 'currency'] and (j ->> 'spend_today_cents')::int >= 0
     from public.admin_ads_stats() j)
  and (select (j ->> 'spend_7d_cents')::int >= 640 from public.admin_ads_stats(true) j));
select pg_temp.check('analyst: revenue shows spend by day and business, refunds and outstanding balances',
  (select (select sum((x ->> 'spend_cents')::numeric) from jsonb_array_elements(j -> 'series') x) >= 640 and j -> 'by_business' @> '[{"name":"Starlight Tea"}]'
          and (j -> 'ledger' ->> 'refunds_cents')::int >= 40 and (j -> 'outstanding' ->> 'balance_cents')::int >= 4650 from public.admin_ads_revenue(null, null, true) j));
select pg_temp.must_fail('analyst cannot adjust balances', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b1'), 'credit', 100, 'nope')$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000e', 'aal2');
select pg_temp.check('support: advertiser detail without ledger or billing contact', (select j -> 'ledger' = 'null'::jsonb and j -> 'business' -> 'billing_email' = 'null'::jsonb
  from public.admin_ads_business((select v from ids where k = 'b1')) j));
select pg_temp.must_fail('support cannot open revenue', $$select public.admin_ads_revenue()$$, 'permission denied');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select pg_temp.check('admin: advertisers list, detail with ledger, campaigns overview',
  (select j -> 'items' @> '[{"name":"Starlight Tea"}]' from public.admin_ads_businesses('starlight') j)
  and (select jsonb_array_length(j -> 'ledger') >= 6 from public.admin_ads_business((select v from ids where k = 'b1')) j)
  and (select (j ->> 'total')::int >= 3 from public.admin_ads_campaigns('all') j));
-- conflict of interest: staff who belong to a business cannot review or fund it
select pg_temp.as_owner();
insert into public.business_members (business_id, user_id, role) values ((select v from ids where k = 'b2'), '40000000-0000-4000-8000-00000000000a', 'admin');
select pg_temp.as_user('40000000-0000-4000-8000-00000000000a', 'aal2');
select pg_temp.must_fail('staff cannot credit a business they belong to', $$select public.admin_ads_adjust_balance((select v from ids where k = 'b2'), 'credit', 100000, 'self dealing')$$, 'business you belong to');

-- ── 15. campaign lifecycle ends cleanly ────────────────────────────────
select pg_temp.as_user('40000000-0000-4000-8000-000000000001');
select pg_temp.check('a campaign with delivery is ended, not deleted', (select (j ->> 'deleted') = 'false' from public.ad_campaign_delete((select v from ids where k = 'c1')) j));
select pg_temp.must_fail('ended campaigns cannot be resumed', $$select public.ad_set_paused((select v from ids where k = 'c1'), false)$$, 'not paused');
select pg_temp.check('a draft without delivery is deleted', (select (j ->> 'deleted') = 'true' from public.ad_campaign_delete(
  (select (public.ad_campaign_save((select v from ids where k = 'b1'), null, '{"name":"tmp","objective":"awareness","daily_budget_cents":500,"bid_cents":500}') ->> 'id')::uuid)) j));
select pg_temp.as_user('40000000-0000-4000-8000-000000000003');
select public.business_member_remove((select v from ids where k = 'b1'), '40000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('after leaving, access ends immediately', $$select public.business_campaigns((select v from ids where k = 'b1'))$$, 'business not found');
select pg_temp.check('…and is_business_member (used by Support) says so', not public.is_business_member((select v from ids where k = 'b1')));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\o
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results where not ok;
select format('business_ads: %s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'business/ads tests failed'; end if; end $$;
rollback;
