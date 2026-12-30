-- Rolls back 20261230130000_membership_plans: quotas return to the free values and the mark disappears. The billing
-- records, public.memberships and the credits already given are kept. Cancel live subscriptions in Stripe first.
update public.app_settings set value = '"off"' where key = 'membership.sales';
update public.app_settings a set value = v.was::jsonb, updated_at = now()
  from (values ('limits.ali_per_day_plus', '25', '10'), ('limits.ali_per_day_premium', '75', '30'), ('limits.ali_per_day_authority', '200', '100'),
               ('limits.ali_images_per_day_plus', '3', '2'), ('limits.ali_images_per_day_premium', '10', '5'), ('limits.ali_images_per_day_authority', '25', '15')) v(key, was, now)
 where a.key = v.key and a.value = v.now::jsonb;
select cron.unschedule(jobid) from cron.job where jobname = 'alienbook-member-credits';
create or replace function pg_temp.unpatch(_fn regproc, _from text, _to text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn); begin if position(_from in d) > 0 then execute replace(d, _from, _to); end if; end $$;
select pg_temp.unpatch('private.transmissions_before_insert', $a$private.member_limit(new.author_id, 'post_chars', private.setting_int('content.max_post_chars', 2200))$a$, $b$private.setting_int('content.max_post_chars', 2200)$b$);
select pg_temp.unpatch('private.transmissions_before_update', $a$private.member_limit(old.author_id, 'post_chars', private.setting_int('content.max_post_chars', 2200))$a$, $b$private.setting_int('content.max_post_chars', 2200)$b$);
select pg_temp.unpatch('private.transmissions_before_update', $a$private.member_limit(old.author_id, 'edit_hours', private.setting_int('content.edit_window_hours', 24))$a$, $b$private.setting_int('content.edit_window_hours', 24)$b$);
select pg_temp.unpatch('public.schedule_transmission', $a$private.member_limit(v, 'post_chars', private.setting_int('content.max_post_chars', 2200))$a$, $b$private.setting_int('content.max_post_chars', 2200)$b$);
select pg_temp.unpatch('public.schedule_transmission', $a$private.member_limit(v, 'scheduled_posts', 50)$a$, '50');
select pg_temp.unpatch('public.portrait_claim', $a$private.member_limit(_uid, 'portraits_per_day', private.setting_int('limits.portraits_per_day', 3))$a$, $b$private.setting_int('limits.portraits_per_day', 3)$b$);
select pg_temp.unpatch('public.portrait_quota', $a$private.member_limit((select auth.uid()), 'portraits_per_day', private.setting_int('limits.portraits_per_day', 3))$a$, $b$private.setting_int('limits.portraits_per_day', 3)$b$);
select pg_temp.unpatch('private.post_signals', $a$(coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1) * private.member_reach(t.author_id))::real$a$, $b$coalesce(case when sig.reach_expires_at is null or sig.reach_expires_at > now() then sig.reach_multiplier end, 1)::real$b$);
select pg_temp.unpatch('public.support_create_ticket', $a$coalesce((select p.support_priority from private.membership_plans p where p.tier = private.member_tier(v)), 3)$a$, '3');
select pg_temp.unpatch('public.get_my_profile', $a$jsonb_build_object('membership', private.membership_json(v)) || $a$, '');
select pg_temp.unpatch('public.export_my_data', $a$    'membership', (select to_jsonb(m) - 'user_id' from public.memberships m where m.user_id = v),
$a$, '');
select pg_temp.unpatch('private.profile_json', $a$ 'verified', private.verified_mark(p.id),$a$, '');
drop trigger if exists app_settings_membership_opened on public.app_settings;
drop function if exists private.membership_opened(), public.my_membership(), public.membership_catalog(), public.membership_billing(uuid), public.membership_set_customer(uuid, text, boolean),
  public.membership_sync(text, text, text, text, timestamptz, timestamptz, text), private.membership_json(uuid), private.member_credits(uuid),
  private.member_reach(uuid), private.verified_mark(uuid), private.member_limit(uuid, text, integer);
-- Longer posts stay readable, so the wider length constraint stays; the posting functions enforce 2,200 again.
