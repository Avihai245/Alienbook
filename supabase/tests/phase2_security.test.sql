-- Regression tests for docs/reports/security-review-phase2.md fixes (migration 20261130000800).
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
grant execute on all functions in schema pg_temp to anon, authenticated;

-- ── fixtures ────────────────────────────────────────────────────────────
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', ('46000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, 'authenticated', 'authenticated',
       'p2s_' || h || '@x.test', '', case when h = 'unconfirmed' then null else now() end, '{"provider":"email"}', json_build_object('handle', 'p2s_' || h)::jsonb, now(), now()
  from (values (1,'owner'), (2,'admin'), (3,'invitee'), (4,'author'), (5,'fresh'), (6,'unconfirmed'), (7,'older')) v(n, h);
update public.profiles set onboarding_complete = true, is_test = true where id::text like '46000000-0000-4000-8000-%';
update public.profiles set created_at = now() - interval '30 days' where id in ('46000000-0000-4000-8000-000000000004', '46000000-0000-4000-8000-000000000006', '46000000-0000-4000-8000-000000000007');
insert into public.app_settings (key, value, is_public) values ('media.public_origin', '"http://127.0.0.1:54321"', false)
  on conflict (key) do update set value = excluded.value;
update public.app_settings set value = '20' where key = 'ads.min_audience';
update public.app_settings set value = '48' where key = 'ads.min_viewer_age_hours';
insert into storage.objects (id, bucket_id, name, owner, owner_id, version)
values ('47000000-0000-4000-8000-000000000001', 'post-media', '46000000-0000-4000-8000-000000000001/ad.png', '46000000-0000-4000-8000-000000000001',
        '46000000-0000-4000-8000-000000000001', 'v1');

-- ── H-1: media must be on this project's host and exist ─────────────────
select pg_temp.as_user('46000000-0000-4000-8000-000000000001');
select pg_temp.check('H-1: own uploaded file on this project''s host is accepted',
  private.own_post_media('http://127.0.0.1:54321/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000001/ad.png'));
select pg_temp.check('H-1: the same path on another host (tracking pixel) is refused',
  not private.own_post_media('https://evil.example/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000001/ad.png'));
select pg_temp.check('H-1: a file that does not exist in storage is refused',
  not private.own_post_media('http://127.0.0.1:54321/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000001/missing.png'));
select pg_temp.check('H-1: another being''s folder is refused',
  not private.own_post_media('http://127.0.0.1:54321/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000004/ad.png'));

-- ── M-1: stored files cannot be overwritten; approval pins the object ───
select pg_temp.as_owner();
select pg_temp.check('M-1: no overwrite policy on post-media',
  not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'post-media owner update'));
select pg_temp.check('M-1: the pinned object is intact',
  private.ad_media_intact('http://127.0.0.1:54321/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000001/ad.png', '47000000-0000-4000-8000-000000000001', 'v1'));
update storage.objects set version = 'v2' where id = '47000000-0000-4000-8000-000000000001';
select pg_temp.check('M-1: a replaced file (new version) stops delivery',
  not private.ad_media_intact('http://127.0.0.1:54321/storage/v1/object/public/post-media/46000000-0000-4000-8000-000000000001/ad.png', '47000000-0000-4000-8000-000000000001', 'v1'));
select pg_temp.check('M-1: ads without media are unaffected', private.ad_media_intact(null, null, null));

-- ── M-2: targeting reads public posts only; minimum audience ────────────
insert into public.transmissions (id, author_id, content, visibility) values
  ('48000000-0000-4000-8000-000000000001', '46000000-0000-4000-8000-000000000004', 'private note #p2ssecret', 'followers'),
  ('48000000-0000-4000-8000-000000000002', '46000000-0000-4000-8000-000000000004', 'public note #p2spublic', 'public');
select pg_temp.check('M-2: a hashtag used only in a followers-only post is not targetable',
  not private.ad_public_hashtag_user('46000000-0000-4000-8000-000000000004', array['p2ssecret']));
select pg_temp.check('M-2: a hashtag from a public post is targetable',
  private.ad_public_hashtag_user('46000000-0000-4000-8000-000000000004', array['p2spublic']));
select pg_temp.as_user('46000000-0000-4000-8000-000000000001');
create temp table t_biz as select (public.business_create('P2S Tea', '{}'::jsonb) ->> 'id')::uuid as id;
grant select on t_biz to authenticated;
create temp table t_est as select public.ad_estimate_reach((select id from t_biz), '{"hashtags":["p2spublic"]}'::jsonb) as r;
grant select on t_est to authenticated;
select pg_temp.check('M-2: tiny audiences are not disclosed (reach null, below_minimum)',
  (select r -> 'reach' = 'null'::jsonb and (r ->> 'below_minimum')::boolean from t_est), (select r::text from t_est));
select pg_temp.as_owner();
select pg_temp.check('M-2: (control) the public-hashtag author counts before opting out',
  private.ad_audience_size((select id from t_biz), '{}', '{}', array['p2spublic'], '{}') = 1);
insert into public.privacy_settings (user_id, personalized_ads) values ('46000000-0000-4000-8000-000000000004', false)
  on conflict (user_id) do update set personalized_ads = false;
select pg_temp.check('M-2: beings who opted out of personalised ads are not counted in a targeted audience',
  private.ad_audience_size((select id from t_biz), '{}', '{}', array['p2spublic'], '{}') = 0);

-- ── M-3: only established viewers see (and are billed for) ads ──────────
select pg_temp.check('M-3: a brand-new account is not an ad viewer', not private.ad_viewer_established('46000000-0000-4000-8000-000000000005'));
select pg_temp.check('M-3: an unconfirmed email is not an ad viewer', not private.ad_viewer_established('46000000-0000-4000-8000-000000000006'));
select pg_temp.check('M-3: an established, confirmed account is', private.ad_viewer_established('46000000-0000-4000-8000-000000000007'));

-- ── L-1 / L-4: column privileges ────────────────────────────────────────
select pg_temp.as_user('46000000-0000-4000-8000-000000000001');
select pg_temp.must_fail('L-1: billing details are not column-readable', $$select billing_email from public.businesses limit 1$$, 'permission denied');
select pg_temp.check('L-1: the business name stays readable to members', (select count(*) = 1 from public.businesses where id = (select id from t_biz)));
select pg_temp.must_fail('L-4: the ad reviewer is not visible to advertisers', $$select reviewed_by from public.ad_creatives limit 1$$, 'permission denied');

-- ── L-2: an invitation dies with its inviter's authority ────────────────
select public.business_invite((select id from t_biz), 'p2s_admin', 'admin');
select pg_temp.as_user('46000000-0000-4000-8000-000000000002');
select public.business_invitation_respond((select id from public.business_invitations where invitee_id = '46000000-0000-4000-8000-000000000002' and status = 'pending'), true);
select public.business_invite((select id from t_biz), 'p2s_invitee', 'admin');
select pg_temp.as_user('46000000-0000-4000-8000-000000000001');
select public.business_member_remove((select id from t_biz), '46000000-0000-4000-8000-000000000002');
select pg_temp.as_owner();
create temp table t_inv as select id from public.business_invitations where invitee_id = '46000000-0000-4000-8000-000000000003' and status = 'pending';
grant select on t_inv to authenticated;
select pg_temp.as_user('46000000-0000-4000-8000-000000000003');
select pg_temp.must_fail('L-2: an invitation from a removed admin can no longer be accepted',
  $$select public.business_invitation_respond((select id from t_inv), true)$$, 'no longer valid');
select pg_temp.as_owner();
select pg_temp.check('L-2: the invitee did not become a member',
  not exists (select 1 from public.business_members where user_id = '46000000-0000-4000-8000-000000000003'));

-- ── L-4: export without staff ids ───────────────────────────────────────
update public.transmissions set moderation_state = 'removed', moderated_by = '46000000-0000-4000-8000-000000000001', moderated_at = now()
 where id = '48000000-0000-4000-8000-000000000002';
select pg_temp.as_user('46000000-0000-4000-8000-000000000004');
select pg_temp.check('L-4: export_my_data does not reveal which staff member moderated a post',
  not exists (select 1 from jsonb_array_elements(public.export_my_data() -> 'transmissions') x where x ? 'moderated_by'));

-- ── summary ─────────────────────────────────────────────────────────────
select pg_temp.as_owner();
\pset tuples_only on
select case when ok then 'PASS  ' else 'FAIL  ' end || name || coalesce('  -> ' || detail, '') from t_results;
select format('%s passed, %s failed', count(*) filter (where ok), count(*) filter (where not ok)) from t_results;
\pset tuples_only off
do $$ begin if exists (select 1 from t_results where not ok) then raise exception 'phase 2 security tests failed'; end if; end $$;
rollback;
