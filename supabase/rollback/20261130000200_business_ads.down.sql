-- Rollback of 20261130000200_business_ads.sql
-- Restores the previous (owner-based) ads behaviour: legacy RPCs, policies, grants, triggers and
-- constraints. Keeps all data: the new tables and columns stay (locked: RLS on, no policies, no grants)
-- so that re-applying the migration continues where it left off. The ledger stays append-only.
set search_path = public;

-- 1. New policies and grants.
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public'
            and tablename in ('businesses', 'business_members', 'business_invitations', 'ad_accounts', 'ad_campaigns', 'ad_creatives', 'ad_targeting',
                              'ad_audiences', 'ad_ledger', 'ad_invoices', 'ad_invoice_lines', 'ad_daily_stats')
            and (policyname like 'Members read%' or policyname like 'Billing roles read%' or policyname = 'Invitee and team managers read invitations') loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
revoke all on public.businesses, public.business_members, public.business_invitations, public.ad_audiences, public.ad_ledger, public.ad_invoices,
  public.ad_invoice_lines, public.ad_daily_stats, public.ad_hidden, public.ad_reports from public, anon, authenticated;
revoke all on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting, public.ad_impressions, public.ad_clicks,
  public.ad_conversions, public.ad_reviews from public, anon, authenticated;

-- 2. New functions (everything this migration created or replaced; the immutability triggers keep theirs).
drop trigger if exists ad_creatives_rereview on public.ad_creatives;
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'public' and (p.proname like 'business\_%' or p.proname like 'admin\_ads\_%'
                     or p.proname in ('is_business_member', 'my_businesses', 'ad_campaign_save', 'ad_save', 'ad_archive', 'ad_submit_for_review', 'ad_set_paused',
                                      'ad_campaign_delete', 'ad_audience_save', 'ad_audience_delete', 'ad_estimate_reach', 'ad_campaign_get', 'get_feed_ads',
                                      'record_ad_impression', 'record_ad_click', 'ad_hide', 'ad_why', 'ad_report')))
               or (n.nspname = 'private' and (p.proname like 'business\_%' or p.proname in ('ad_mini', 'ad_event_cost_mc', 'ad_unit_cost_mc', 'ad_pacing_allowance_mc',
                     'ad_budget_ok', 'ad_ledger_post', 'ad_settle', 'ad_charge', 'ad_targeting_clean', 'jsonb_text_array', 'ad_eligible', 'ad_roll', 'ad_delivery',
                     'ad_campaign_json', 'ad_statement', 'ad_issue_invoices', 'ad_notify_team', 'ad_business_admin_json', 'ad_creatives_rereview'))) loop
    execute format('drop function if exists %s cascade', f.sig);
  end loop;
end $$;

-- 3. Campaign-level review state, as the legacy functions expect it.
update public.ad_campaigns c set status = 'pending'
 where c.status = 'active' and exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.review_status = 'pending')
   and not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.review_status = 'approved' and cr.status = 'active');
update public.ad_campaigns c set status = 'rejected'
 where c.status = 'active' and exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.review_status = 'rejected')
   and not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.review_status in ('approved', 'pending') and cr.status = 'active');
insert into public.ad_reviews (campaign_id, decision)
select c.id, case c.status when 'pending' then 'pending' when 'rejected' then 'rejected' else 'approved' end
  from public.ad_campaigns c where c.status in ('pending', 'rejected', 'active')
on conflict (campaign_id) do update set decision = excluded.decision;

-- 4. Constraints, where the data still allows them (rows created under the business model may not).
alter table public.ad_campaigns drop constraint if exists ad_campaigns_account_id_fkey,
  add constraint ad_campaigns_account_id_fkey foreign key (account_id) references public.ad_accounts (id) on delete cascade;
alter table public.ad_accounts drop constraint if exists ad_accounts_owner_id_fkey,
  add constraint ad_accounts_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;
alter table public.ad_campaigns drop constraint if exists ad_campaigns_owner_id_fkey,
  add constraint ad_campaigns_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;
alter table public.ad_creatives drop constraint if exists ad_creatives_owner_id_fkey,
  add constraint ad_creatives_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;
alter table public.ad_targeting drop constraint if exists ad_targeting_owner_id_fkey,
  add constraint ad_targeting_owner_id_fkey foreign key (owner_id) references auth.users (id) on delete cascade;
do $$
begin
  if not exists (select 1 from public.ad_accounts where owner_id is null) then alter table public.ad_accounts alter column owner_id set not null; end if;
  if not exists (select 1 from public.ad_campaigns where owner_id is null) then alter table public.ad_campaigns alter column owner_id set not null; end if;
  if not exists (select 1 from public.ad_creatives where owner_id is null) then alter table public.ad_creatives alter column owner_id set not null; end if;
  if not exists (select 1 from public.ad_targeting where owner_id is null) then alter table public.ad_targeting alter column owner_id set not null; end if;
  if not exists (select 1 from public.ad_accounts group by owner_id having count(*) > 1)
     and not exists (select 1 from pg_constraint where conname = 'ad_accounts_owner_id_key') then
    alter table public.ad_accounts add constraint ad_accounts_owner_id_key unique (owner_id);
  else raise notice 'ad_accounts_owner_id_key not restored: a being owns several ad accounts';
  end if;
  if not exists (select 1 from public.ad_impressions group by campaign_id, viewer_id, day having count(*) > 1)
     and not exists (select 1 from pg_constraint where conname = 'ad_impressions_campaign_id_viewer_id_day_key') then
    alter table public.ad_impressions add constraint ad_impressions_campaign_id_viewer_id_day_key unique (campaign_id, viewer_id, day);
  else raise notice 'ad_impressions unique (campaign, viewer, day) not restored: frequency-capped impressions exist';
  end if;
end $$;

-- ── legacy functions (bodies exactly as they were before this migration) ──
CREATE OR REPLACE FUNCTION public.ad_account_stats(_owner uuid)
 RETURNS TABLE(impressions bigint, reach bigint, clicks bigint, conversions bigint, spend_cents bigint, active_campaigns bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if _owner <> auth.uid() and not public.is_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;

  return query
  with owned as (
    select id, bid_cpm_cents, status from public.ad_campaigns where owner_id = _owner
  )
  select
    (select count(*) from public.ad_impressions i join owned o on o.id = i.campaign_id),
    (select count(distinct i.viewer_id) from public.ad_impressions i join owned o on o.id = i.campaign_id),
    (select count(*) from public.ad_clicks k join owned o on o.id = k.campaign_id),
    (select count(*) from public.ad_conversions v join owned o on o.id = v.campaign_id),
    coalesce((
      select round(sum(
        (select count(*) from public.ad_impressions i where i.campaign_id = o.id)::numeric
        * o.bid_cpm_cents / 1000.0))
      from owned o), 0)::bigint,
    (select count(*) from owned where status = 'active');
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_spend_cents(_campaign uuid)
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(
    round(
      (select count(*) from public.ad_impressions i where i.campaign_id = _campaign)::numeric
      * (select bid_cpm_cents from public.ad_campaigns c where c.id = _campaign)::numeric
      / 1000.0
    ), 0)::bigint;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_stats(_campaign uuid)
 RETURNS TABLE(impressions bigint, reach bigint, clicks bigint, conversions bigint, spend_cents bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = auth.uid() or public.is_admin(auth.uid()))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  select
    (select count(*) from public.ad_impressions i where i.campaign_id = _campaign),
    (select count(distinct i.viewer_id) from public.ad_impressions i where i.campaign_id = _campaign),
    (select count(*) from public.ad_clicks k where k.campaign_id = _campaign),
    (select count(*) from public.ad_conversions v where v.campaign_id = _campaign),
    public.ad_campaign_spend_cents(_campaign);
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_campaign_timeseries(_campaign uuid, _days integer DEFAULT 14)
 RETURNS TABLE(day date, impressions bigint, clicks bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (
    select 1 from public.ad_campaigns c
    where c.id = _campaign
      and (c.owner_id = (select auth.uid()) or public.is_admin((select auth.uid())))
  ) then
    raise exception 'not authorized';
  end if;

  return query
  with days as (
    select generate_series(
      (current_date - (least(greatest(_days, 1), 90) - 1)),
      current_date,
      interval '1 day'
    )::date as day
  )
  select d.day,
    (select count(*) from public.ad_impressions i
       where i.campaign_id = _campaign and i.created_at::date = d.day),
    (select count(*) from public.ad_clicks k
       where k.campaign_id = _campaign and k.created_at::date = d.day)
  from days d
  order by d.day;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.ad_review_decide(_campaign uuid, _decision text, _reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); st text;
begin
  if not private.is_staff(array['super_admin', 'admin', 'moderator']) then raise exception 'staff only' using errcode = '42501'; end if;
  if _decision not in ('approved', 'rejected') then raise exception 'decision must be approved or rejected' using errcode = '22023'; end if;
  update public.ad_reviews set decision = _decision, reason = left(_reason, 500), reviewer_id = v, reviewed_at = now()
   where campaign_id = _campaign and decision = 'pending';
  if not found then raise exception 'no pending review for this campaign' using errcode = 'P0002'; end if;
  st := case when _decision = 'approved' then 'active' else 'rejected' end;
  update public.ad_campaigns set status = st, updated_at = now() where id = _campaign and status = 'pending';
  insert into public.admin_audit_log (actor_id, action, target_type, target_id, details)
  values (v, 'ad_review_' || _decision, 'ad_campaign', _campaign::text, jsonb_build_object('reason', left(_reason, 500)));
  return jsonb_build_object('ok', true, 'status', st);
end $function$
;
CREATE OR REPLACE FUNCTION public.ad_set_paused(_campaign uuid, _paused boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); c public.ad_campaigns; approved boolean; st text;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into c from public.ad_campaigns where id = _campaign and owner_id = v;
  if c.id is null then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  approved := exists (select 1 from public.ad_reviews r where r.campaign_id = c.id and r.decision = 'approved');
  if _paused then
    if c.status not in ('active', 'pending') then raise exception 'only running or in-review campaigns can be paused' using errcode = '22023'; end if;
    st := 'paused';
  else
    if c.status <> 'paused' then raise exception 'this campaign is not paused' using errcode = '22023'; end if;
    st := case when approved then 'active' else 'draft' end;
  end if;
  update public.ad_campaigns set status = st, updated_at = now() where id = c.id;
  return jsonb_build_object('ok', true, 'status', st);
end $function$
;
CREATE OR REPLACE FUNCTION public.ad_submit_for_review(_campaign uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); c public.ad_campaigns;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into c from public.ad_campaigns where id = _campaign and owner_id = v;
  if c.id is null then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  if c.status not in ('draft', 'rejected', 'paused') then raise exception 'this campaign is already % ', c.status using errcode = '22023'; end if;
  if not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and char_length(cr.headline) > 0
                  and (cr.destination_url is not null or cr.in_app_target is not null)) then
    raise exception 'add an ad with a headline and a link before submitting' using errcode = '22023';
  end if;
  update public.ad_campaigns set status = 'pending', updated_at = now() where id = c.id;
  insert into public.ad_reviews (campaign_id, decision) values (c.id, 'pending')
  on conflict (campaign_id) do update set decision = 'pending', reason = null, reviewer_id = null, reviewed_at = null, created_at = now();
  return jsonb_build_object('ok', true, 'status', 'pending', 'serving', private.setting_bool('features.ads', false));
end $function$
;
CREATE OR REPLACE FUNCTION public.admin_review_campaign(_campaign uuid, _decision text, _reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'not authorized';
  end if;
  if _decision not in ('approved','rejected') then
    raise exception 'invalid decision';
  end if;

  insert into public.ad_reviews(campaign_id, decision, reason, reviewer_id, reviewed_at)
  values (_campaign, _decision, _reason, auth.uid(), now())
  on conflict (campaign_id) do update
    set decision = excluded.decision,
        reason = excluded.reason,
        reviewer_id = excluded.reviewer_id,
        reviewed_at = excluded.reviewed_at;

  update public.ad_campaigns
    set status = case when _decision = 'approved' then 'active' else 'rejected' end,
        updated_at = now()
    where id = _campaign;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.estimate_ad_reach(_species text[] DEFAULT '{}'::text[], _communities uuid[] DEFAULT '{}'::uuid[])
 RETURNS bigint
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select count(distinct p.id)::bigint
    from public.profiles p
   where not p.is_demo and p.account_status = 'active'
     and (coalesce(array_length(_species, 1), 0) = 0 or p.species::text = any(_species))
     and (coalesce(array_length(_communities, 1), 0) = 0
          or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any(_communities)));
$function$
;
CREATE OR REPLACE FUNCTION public.record_ad_click(_campaign uuid, _creative uuid, _viewer text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.setting_bool('features.ads', false) then return; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return; end if;
  insert into public.ad_clicks (campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()));
end $function$
;
CREATE OR REPLACE FUNCTION public.record_ad_conversion(_campaign uuid, _creative uuid, _viewer text, _value_cents bigint DEFAULT 0)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.setting_bool('features.ads', false) then return; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return; end if;
  insert into public.ad_conversions (campaign_id, creative_id, viewer_id, user_id, value_cents)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()), greatest(0, least(coalesce(_value_cents, 0), 100000000)));
end $function$
;
CREATE OR REPLACE FUNCTION public.record_ad_impression(_campaign uuid, _creative uuid, _viewer text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare _inserted integer; _budget bigint;
begin
  if not private.setting_bool('features.ads', false) then return false; end if;
  if not exists (select 1 from public.ad_campaigns where id = _campaign and status = 'active') then return false; end if;
  insert into public.ad_impressions (campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, left(coalesce((select auth.uid())::text, _viewer, 'anon'), 100), (select auth.uid()))
  on conflict (campaign_id, viewer_id, day) do nothing;
  get diagnostics _inserted = row_count;
  if _inserted > 0 then
    select lifetime_budget_cents into _budget from public.ad_campaigns where id = _campaign;
    if _budget is not null and _budget > 0 and public.ad_campaign_spend_cents(_campaign) >= _budget then
      update public.ad_campaigns set status = 'ended', updated_at = now() where id = _campaign and status = 'active';
    end if;
  end if;
  return _inserted > 0;
end $function$
;
CREATE OR REPLACE FUNCTION public.serve_ads(_viewer_species text DEFAULT NULL::text, _format text DEFAULT 'feed'::text, _limit integer DEFAULT 3)
 RETURNS TABLE(campaign_id uuid, creative_id uuid, objective text, format text, headline text, body text, media_url text, cta_label text, destination_url text, in_app_target text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, cr.id, c.objective, cr.format, cr.headline, cr.body, cr.media_url, cr.cta_label, cr.destination_url, cr.in_app_target
    from public.ad_campaigns c
    join public.ad_creatives cr on cr.campaign_id = c.id and cr.format = _format
    join public.ad_reviews rv on rv.campaign_id = c.id and rv.decision = 'approved'
    left join public.ad_targeting t on t.campaign_id = c.id
   where private.setting_bool('features.ads', false)
     and c.status = 'active'
     and (c.start_date is null or c.start_date <= now())
     and (c.end_date is null or c.end_date >= now())
     and (c.lifetime_budget_cents = 0 or public.ad_campaign_spend_cents(c.id) < c.lifetime_budget_cents)
     and (t.species is null or coalesce(array_length(t.species, 1), 0) = 0 or (_viewer_species is not null and _viewer_species = any(t.species)))
   order by c.bid_cpm_cents desc, random()
   limit least(greatest(coalesce(_limit, 0), 0), 10);
$function$
;
CREATE OR REPLACE FUNCTION private.ad_content_after_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if not private.is_trusted() then perform private.ad_mark_for_review(new.campaign_id); end if;
  return null;
end $function$
;
CREATE OR REPLACE FUNCTION private.ad_mark_for_review(_campaign uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  -- Called from the invoker trigger below, so it only ever touches the caller's own campaign.
  update public.ad_campaigns set status = 'pending', updated_at = now()
   where id = _campaign and owner_id = (select auth.uid()) and status in ('active', 'pending');
  if found then
    insert into public.ad_reviews (campaign_id, decision) values (_campaign, 'pending')
    on conflict (campaign_id) do update set decision = 'pending', reason = null, reviewer_id = null, reviewed_at = null, created_at = now();
  end if;
end $function$
;
-- ── their grants ──
revoke all on function public.ad_campaign_timeseries(uuid,integer) from public, anon, authenticated;
grant execute on function public.ad_campaign_timeseries(uuid,integer) to authenticated;
grant execute on function public.ad_campaign_timeseries(uuid,integer) to service_role;
revoke all on function public.admin_review_campaign(uuid,text,text) from public, anon, authenticated;
grant execute on function public.admin_review_campaign(uuid,text,text) to service_role;
revoke all on function public.ad_campaign_spend_cents(uuid) from public, anon, authenticated;
grant execute on function public.ad_campaign_spend_cents(uuid) to authenticated;
grant execute on function public.ad_campaign_spend_cents(uuid) to service_role;
revoke all on function private.ad_content_after_write() from public, anon, authenticated;
grant execute on function private.ad_content_after_write() to public;
revoke all on function public.serve_ads(text,text,integer) from public, anon, authenticated;
grant execute on function public.serve_ads(text,text,integer) to public;
grant execute on function public.serve_ads(text,text,integer) to anon;
grant execute on function public.serve_ads(text,text,integer) to authenticated;
grant execute on function public.serve_ads(text,text,integer) to service_role;
revoke all on function private.ad_mark_for_review(uuid) from public, anon, authenticated;
grant execute on function private.ad_mark_for_review(uuid) to authenticated;
revoke all on function public.record_ad_impression(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.record_ad_impression(uuid,uuid,text) to public;
grant execute on function public.record_ad_impression(uuid,uuid,text) to anon;
grant execute on function public.record_ad_impression(uuid,uuid,text) to authenticated;
grant execute on function public.record_ad_impression(uuid,uuid,text) to service_role;
revoke all on function public.record_ad_click(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.record_ad_click(uuid,uuid,text) to public;
grant execute on function public.record_ad_click(uuid,uuid,text) to anon;
grant execute on function public.record_ad_click(uuid,uuid,text) to authenticated;
grant execute on function public.record_ad_click(uuid,uuid,text) to service_role;
revoke all on function public.record_ad_conversion(uuid,uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.record_ad_conversion(uuid,uuid,text,bigint) to public;
grant execute on function public.record_ad_conversion(uuid,uuid,text,bigint) to anon;
grant execute on function public.record_ad_conversion(uuid,uuid,text,bigint) to authenticated;
grant execute on function public.record_ad_conversion(uuid,uuid,text,bigint) to service_role;
revoke all on function public.ad_campaign_stats(uuid) from public, anon, authenticated;
grant execute on function public.ad_campaign_stats(uuid) to authenticated;
grant execute on function public.ad_campaign_stats(uuid) to service_role;
revoke all on function public.ad_submit_for_review(uuid) from public, anon, authenticated;
grant execute on function public.ad_submit_for_review(uuid) to authenticated;
grant execute on function public.ad_submit_for_review(uuid) to service_role;
revoke all on function public.ad_set_paused(uuid,boolean) from public, anon, authenticated;
grant execute on function public.ad_set_paused(uuid,boolean) to authenticated;
grant execute on function public.ad_set_paused(uuid,boolean) to service_role;
revoke all on function public.ad_review_decide(uuid,text,text) from public, anon, authenticated;
grant execute on function public.ad_review_decide(uuid,text,text) to authenticated;
grant execute on function public.ad_review_decide(uuid,text,text) to service_role;
revoke all on function public.ad_account_stats(uuid) from public, anon, authenticated;
grant execute on function public.ad_account_stats(uuid) to authenticated;
grant execute on function public.ad_account_stats(uuid) to service_role;
revoke all on function public.estimate_ad_reach(text[],uuid[]) from public, anon, authenticated;
grant execute on function public.estimate_ad_reach(text[],uuid[]) to authenticated;
grant execute on function public.estimate_ad_reach(text[],uuid[]) to service_role;
-- ── triggers ──
CREATE TRIGGER ad_targeting_after_write AFTER INSERT OR UPDATE ON public.ad_targeting FOR EACH ROW EXECUTE FUNCTION private.ad_content_after_write();
CREATE TRIGGER ad_creatives_after_write AFTER INSERT OR UPDATE ON public.ad_creatives FOR EACH ROW EXECUTE FUNCTION private.ad_content_after_write();
-- ── policies ──
create policy "Owners create own ad account" on public.ad_accounts for insert to authenticated with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners read own ad account" on public.ad_accounts for select to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners update own ad account" on public.ad_accounts for update to authenticated using ((( SELECT auth.uid() AS uid) = owner_id)) with check ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins read campaigns" on public.ad_campaigns for select to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners and admins update campaigns" on public.ad_campaigns for update to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid)))) with check (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners create campaigns" on public.ad_campaigns for insert to authenticated with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM ad_accounts a
  WHERE ((a.id = ad_campaigns.account_id) AND (a.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners delete campaigns" on public.ad_campaigns for delete to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners and admins read clicks" on public.ad_clicks for select to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_clicks.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners and admins read conversions" on public.ad_conversions for select to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_conversions.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners and admins read creatives" on public.ad_creatives for select to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners delete creatives" on public.ad_creatives for delete to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners update creatives" on public.ad_creatives for update to authenticated using ((owner_id = ( SELECT auth.uid() AS uid))) with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_creatives.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners write creatives" on public.ad_creatives for insert to authenticated with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_creatives.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners and admins read impressions" on public.ad_impressions for select to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_impressions.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Admins update reviews" on public.ad_reviews for update to authenticated using (is_admin(( SELECT auth.uid() AS uid))) with check (is_admin(( SELECT auth.uid() AS uid)));
create policy "Owners and admins read reviews" on public.ad_reviews for select to authenticated using ((is_admin(( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_reviews.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners and admins read targeting" on public.ad_targeting for select to authenticated using (((( SELECT auth.uid() AS uid) = owner_id) OR is_admin(( SELECT auth.uid() AS uid))));
create policy "Owners delete targeting" on public.ad_targeting for delete to authenticated using ((( SELECT auth.uid() AS uid) = owner_id));
create policy "Owners update targeting" on public.ad_targeting for update to authenticated using ((owner_id = ( SELECT auth.uid() AS uid))) with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_targeting.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
create policy "Owners write targeting" on public.ad_targeting for insert to authenticated with check (((owner_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM ad_campaigns c
  WHERE ((c.id = ad_targeting.campaign_id) AND (c.owner_id = ( SELECT auth.uid() AS uid)))))));
-- ── table and column grants ──
grant select on public.ad_accounts to anon;
grant select on public.ad_campaigns to anon;
grant select on public.ad_clicks to anon;
grant select on public.ad_clicks to authenticated;
grant select on public.ad_conversions to anon;
grant select on public.ad_conversions to authenticated;
grant select on public.ad_creatives to anon;
grant select on public.ad_impressions to anon;
grant select on public.ad_impressions to authenticated;
grant select on public.ad_reviews to anon;
grant select on public.ad_reviews to authenticated;
grant select on public.ad_targeting to anon;
grant select, delete on public.ad_accounts to authenticated;
grant select, delete on public.ad_campaigns to authenticated;
grant select, delete on public.ad_creatives to authenticated;
grant select, delete on public.ad_targeting to authenticated;
grant insert (account_id, bid_cpm_cents, daily_budget_cents, end_date, lifetime_budget_cents, name, objective, owner_id, start_date) on public.ad_campaigns to authenticated;
grant insert (hashtags, interests, languages, owner_id, locations, species, campaign_id, communities) on public.ad_targeting to authenticated;
grant insert (in_app_target, cta_label, campaign_id, destination_url, media_url, body, format, headline, owner_id) on public.ad_creatives to authenticated;
grant insert (name, currency, owner_id) on public.ad_accounts to authenticated;
grant update (daily_budget_cents, end_date, lifetime_budget_cents, name, objective, bid_cpm_cents, start_date) on public.ad_campaigns to authenticated;
grant update (locations, communities, languages, hashtags, species, interests) on public.ad_targeting to authenticated;
grant update (media_url, cta_label, headline, destination_url, in_app_target, body) on public.ad_creatives to authenticated;
grant update (name) on public.ad_accounts to authenticated;
