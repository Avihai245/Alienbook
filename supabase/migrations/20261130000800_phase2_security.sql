-- 20261130000800 — fixes from docs/reports/security-review-phase2.md (phase A, backward compatible).
--   H-1  media URLs (ads, community avatars/covers) must be on this project's own storage host AND exist in storage.
--   M-1  post-media objects are immutable (no overwrite policy); an approved ad pins the stored object, and a swapped
--        file stops delivery until the ad is reviewed again.
--   M-2  hashtag targeting only uses public posts; the personalised-ads opt-out is honoured; audiences smaller than
--        ads.min_audience (default 20) cannot be estimated precisely or served; estimates are rounded.
--   M-3  only established viewers (account ≥ ads.min_viewer_age_hours, default 48, confirmed email, active, not
--        low-reputation) are shown — and billed for — ads.
--   L-1  billing details of a business are no longer column-readable by every member (RPCs gate them by role).
--   L-2  an invitation is void once its inviter can no longer grant that role.
--   L-3/L-4  export_my_data: ad-account balances only for billing roles; staff ids removed; ad reviewer hidden from advertisers.
--   L-5  admin_ranking_preview is audited and masks non-public excerpts.
-- No existing rows are changed except: storage policy removed, two nullable columns added.

insert into public.app_settings (key, value, is_public, description) values
  ('ads.min_audience', '20', false, 'Smallest audience an ad may target or be estimated for (k-anonymity).'),
  ('ads.min_viewer_age_hours', '48', false, 'Accounts younger than this are not shown (or billed for) ads.')
on conflict (key) do nothing;

-- ── H-1 ──
create or replace function private.post_media_name(_url text) returns text
language sql immutable set search_path = '' as $$
  select substring(_url from '/storage/v1/object/public/post-media/([0-9a-f-]{36}/[A-Za-z0-9._-]+)$');
$$;

-- The public origin of this project: app_settings media.public_origin when set, else the host the request came in on.
create or replace function private.request_public_host() returns text
language sql stable security definer set search_path = '' as $$
  select lower(coalesce(
    nullif(substring((select s.value #>> '{}' from public.app_settings s where s.key = 'media.public_origin') from '^https?://([^/:?#]+)'), ''),
    nullif(split_part(coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb ->> 'x-forwarded-host', ',', 1), '')));
$$;

create or replace function private.own_post_media(_url text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare host text; expected text; obj_name text;
begin
  if _url is null or char_length(_url) > 2048 then return false; end if;
  if _url !~ ('^https?://[^[:space:]/?#]+/storage/v1/object/public/post-media/' || coalesce((select auth.uid())::text, '-') || '/[A-Za-z0-9._-]+$') then
    return false;
  end if;
  host := lower(substring(_url from '^https?://([^/:?#]+)'));
  expected := private.request_public_host();
  if expected is not null and host is distinct from expected then return false; end if;     -- another host (tracking pixel)
  if _url ~ '^http://' and host not in ('127.0.0.1', 'localhost') then return false; end if;
  obj_name := private.post_media_name(_url);
  return exists (select 1 from storage.objects o where o.bucket_id = 'post-media' and o.name = obj_name);
end $$;
grant execute on function private.own_post_media(text) to authenticated;

-- ── M-1 ──
drop policy if exists "post-media owner update" on storage.objects;
alter table public.ad_creatives add column if not exists media_object_id uuid;
alter table public.ad_creatives add column if not exists media_object_version text;

create or replace function private.ad_media_intact(_url text, _obj uuid, _version text) returns boolean
language sql stable security definer set search_path = '' as $$
  select _url is null or exists (
    select 1 from storage.objects o
     where o.bucket_id = 'post-media' and o.name = private.post_media_name(_url)
       and o.id = _obj and o.version is not distinct from _version);
$$;
revoke execute on function private.ad_media_intact(text, uuid, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION private.ad_creatives_rereview()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (new.headline, new.body, new.media_url, new.cta_label, new.destination_url, new.in_app_target)
     is distinct from (old.headline, old.body, old.media_url, old.cta_label, old.destination_url, old.in_app_target) then
    if old.review_status in ('approved', 'pending', 'rejected') then
      new.review_status := 'pending'; new.submitted_at := now();
    end if;
    new.rejection_reason := null; new.reviewed_by := null; new.reviewed_at := null;
  end if;
  -- approval pins the exact stored file; a later swap of the object stops delivery (private.ad_media_intact)
  if new.review_status = 'approved' and old.review_status is distinct from 'approved' then
    select o.id, o.version into new.media_object_id, new.media_object_version
      from storage.objects o where o.bucket_id = 'post-media' and o.name = private.post_media_name(new.media_url);
  elsif new.review_status <> 'approved' then
    new.media_object_id := null; new.media_object_version := null;
  end if;
  new.updated_at := now();
  return new;
end $function$;

-- ── M-2 / M-3 helpers ──
create or replace function private.ad_viewer_established(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
     where p.id = _uid and p.account_status = 'active' and not p.is_demo and u.email_confirmed_at is not null
       and p.created_at <= now() - make_interval(hours => private.setting_int('ads.min_viewer_age_hours', 48)))
    and coalesce((select s.reputation from public.author_signals s where s.author_id = _uid), 0.5) >= 0.2;
$$;
revoke execute on function private.ad_viewer_established(uuid) from public, anon, authenticated;

-- Hashtags a being used in PUBLIC posts only (never followers-only, protected or private-community posts).
create or replace function private.ad_public_hashtag_user(_uid uuid, _tags text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
     where x.author_id = _uid and x.created_at > now() - interval '90 days' and h.tag = any (_tags)
       and x.visibility = 'public' and x.moderation_state = 'visible' and x.deleted_at is null
       and (x.community_id is null or exists (select 1 from public.communities c where c.id = x.community_id and c.visibility = 'public'))
       and not exists (select 1 from public.profiles p where p.id = _uid and p.is_protected));
$$;
revoke execute on function private.ad_public_hashtag_user(uuid, text[]) from public, anon, authenticated;

alter table public.ad_targeting add column if not exists audience_size integer;

create or replace function private.ad_audience_size(_business uuid, _sp text[], _co uuid[], _ha text[], _lo text[]) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.profiles p
   where not p.is_demo and p.account_status = 'active' and private.ad_viewer_established(p.id)
     and not exists (select 1 from public.business_members bm where bm.business_id = _business and bm.user_id = p.id)
     and (cardinality(_sp) = 0 or p.species::text = any (_sp))
     and (cardinality(_co) = 0 or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any (_co)))
     and (cardinality(_ha) = 0 or private.ad_public_hashtag_user(p.id, _ha))
     and (cardinality(_lo) = 0 or exists (select 1 from unnest(_lo) l where strpos(lower(coalesce(p.location, '')), l) > 0))
     and (cardinality(_sp) + cardinality(_co) + cardinality(_ha) + cardinality(_lo) = 0
          or not coalesce((select not ps.personalized_ads from public.privacy_settings ps where ps.user_id = p.id), false));
$$;
revoke execute on function private.ad_audience_size(uuid, text[], uuid[], text[], text[]) from public, anon, authenticated;

create or replace function private.ad_targeting_size() returns trigger
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  select c.business_id into b from public.ad_campaigns c where c.id = new.campaign_id;
  new.audience_size := private.ad_audience_size(b, coalesce(new.species, '{}'), coalesce(new.communities, '{}'), coalesce(new.hashtags, '{}'), coalesce(new.locations, '{}'));
  return new;
end $$;
drop trigger if exists ad_targeting_size on public.ad_targeting;
create trigger ad_targeting_size before insert or update of species, communities, hashtags, locations on public.ad_targeting
  for each row execute function private.ad_targeting_size();
update public.ad_targeting t set audience_size = private.ad_audience_size(c.business_id, t.species, t.communities, t.hashtags, t.locations)
  from public.ad_campaigns c where c.id = t.campaign_id;

CREATE OR REPLACE FUNCTION private.ad_eligible(_viewer uuid, _limit integer, _exclude uuid[], _only_ad uuid)
 RETURNS TABLE(ad_id uuid, campaign_id uuid, business_id uuid, score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with v as (
    select p.id, p.species::text as sp, lower(coalesce(p.location, '')) as loc
           , coalesce((select not ps.personalized_ads from public.privacy_settings ps where ps.user_id = p.id), false) as opted_out
      from public.profiles p where p.id = _viewer and not p.is_demo and p.account_status = 'active'
       and private.ad_viewer_established(p.id)
  ), k as (
    select private.setting_int('ads.frequency_cap_per_day', 3) as cap, private.setting_int('ads.pacing_burst_pct', 10) as burst,
           date_trunc('day', now() at time zone 'utc') at time zone 'utc' as day_start
  ), cand as (
    select c.id, c.business_id,
           case when c.objective = 'traffic' then c.bid_cpc_cents * ((c.clicks + 1.0) / (c.impressions + 200.0)) * 1000
                else c.bid_cpm_cents * least(2.0, greatest(0.5, ((c.clicks + 1.0) / (c.impressions + 200.0)) / 0.005)) end as score
      from public.ad_campaigns c
      join public.ad_accounts a on a.id = c.account_id
      join public.businesses b on b.id = c.business_id and b.status = 'active'
      cross join v cross join k
      left join public.ad_targeting t on t.campaign_id = c.id
     where c.status = 'active'
       and (c.start_date is null or c.start_date <= now()) and (c.end_date is null or c.end_date > now())
       and (_exclude is null or c.id <> all (_exclude))
       and private.ad_budget_ok(c, a, private.ad_unit_cost_mc(c.objective, c.bid_cpm_cents, c.bid_cpc_cents), k.burst)
       -- minimum audience (no single-person targeting); beings who opted out of personalised ads only get untargeted campaigns
       and (t.campaign_id is null or (coalesce(t.audience_size, 0) >= private.setting_int('ads.min_audience', 20)
         and not (v.opted_out and (cardinality(t.species) + cardinality(t.communities) + cardinality(t.hashtags) + cardinality(t.locations)) > 0)))
       and (t.campaign_id is null or (
             (cardinality(t.species) = 0 or v.sp = any (t.species))
         and (cardinality(t.communities) = 0 or exists (select 1 from public.community_members m where m.user_id = v.id and m.community_id = any (t.communities)))
         and (cardinality(t.hashtags) = 0 or private.ad_public_hashtag_user(v.id, t.hashtags))
         and (cardinality(t.locations) = 0 or exists (select 1 from unnest(t.locations) l where strpos(v.loc, l) > 0))))
       and not exists (select 1 from public.business_members m where m.business_id = c.business_id and m.user_id = v.id)
       and not exists (select 1 from public.ad_hidden h where h.user_id = v.id and h.campaign_id = c.id)
       and (select count(*) from public.ad_impressions i where i.user_id = v.id and i.campaign_id = c.id and i.created_at >= k.day_start) < k.cap
  ), picked as (
    select distinct on (cand.business_id) ad.id as ad_id, cand.id as campaign_id, cand.business_id, cand.score
      from cand
      join lateral (select cr.id from public.ad_creatives cr
                     where cr.campaign_id = cand.id and cr.review_status = 'approved' and cr.status = 'active' and cr.format = 'feed'
                       and private.ad_media_intact(cr.media_url, cr.media_object_id, cr.media_object_version)
                       and (_only_ad is null or cr.id = _only_ad)
                     order by random() limit 1) ad on true
     order by cand.business_id, cand.score desc
  )
  select p.ad_id, p.campaign_id, p.business_id, p.score from picked p order by p.score desc, random()
   limit least(greatest(coalesce(_limit, 0), 0), 5);
$function$;

revoke execute on function private.ad_eligible(uuid, integer, uuid[], uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ad_estimate_reach(_business uuid, _targeting jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t jsonb; sp text[]; co uuid[]; ha text[]; lo text[]; n bigint; total bigint;
begin
  perform private.business_require(_business, 'view', false);
  t := private.ad_targeting_clean(coalesce(_targeting, '{}'::jsonb));
  sp := private.jsonb_text_array(t -> 'species'); co := private.jsonb_text_array(t -> 'communities')::uuid[];
  ha := private.jsonb_text_array(t -> 'hashtags'); lo := private.jsonb_text_array(t -> 'locations');
  select count(*) filter (where (cardinality(sp) = 0 or p.species::text = any (sp))
           and (cardinality(co) = 0 or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any (co)))
           and (cardinality(ha) = 0 or private.ad_public_hashtag_user(p.id, ha))
           and (cardinality(sp) + cardinality(co) + cardinality(ha) + cardinality(lo) = 0
                or not coalesce((select not ps.personalized_ads from public.privacy_settings ps where ps.user_id = p.id), false))
           and (cardinality(lo) = 0 or exists (select 1 from unnest(lo) l where strpos(lower(coalesce(p.location, '')), l) > 0))),
         count(*)
    into n, total
    from public.profiles p
   where not p.is_demo and p.account_status = 'active' and private.ad_viewer_established(p.id)
     and not exists (select 1 from public.business_members bm where bm.business_id = _business and bm.user_id = p.id);
  -- k-anonymity: small audiences are not disclosed (and cannot be served); larger ones are rounded
  if n < private.setting_int('ads.min_audience', 20) then
    return jsonb_build_object('reach', null, 'below_minimum', true, 'minimum', private.setting_int('ads.min_audience', 20), 'total', (round(total / 10.0) * 10)::bigint);
  end if;
  return jsonb_build_object('reach', (round(n / 10.0) * 10)::bigint, 'below_minimum', false, 'minimum', private.setting_int('ads.min_audience', 20), 'total', (round(total / 10.0) * 10)::bigint);
end $function$;

CREATE OR REPLACE FUNCTION public.ad_submit_for_review(_campaign uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.ad_campaigns; n integer;
begin
  select * into c from public.ad_campaigns x where x.id = _campaign for update;
  if c.id is null or not public.is_business_member(c.business_id) then raise exception 'campaign not found' using errcode = 'P0002'; end if;
  perform private.business_require(c.business_id, 'manage_ads');
  if c.status = 'ended' then raise exception 'this campaign has ended' using errcode = '22023'; end if;
  update public.ad_targeting set audience_size = private.ad_audience_size(c.business_id, species, communities, hashtags, locations) where campaign_id = c.id;
  if exists (select 1 from public.ad_targeting t where t.campaign_id = c.id and coalesce(t.audience_size, 0) < private.setting_int('ads.min_audience', 20)) then
    raise exception 'this audience is too small (minimum % beings) — widen the targeting', private.setting_int('ads.min_audience', 20) using errcode = '22023';
  end if;
  if not exists (select 1 from public.ad_creatives cr where cr.campaign_id = c.id and cr.status = 'active') then
    raise exception 'add an ad before submitting' using errcode = '22023';
  end if;
  update public.ad_creatives set review_status = 'pending', submitted_at = now()
   where campaign_id = c.id and status = 'active' and review_status = 'draft';
  get diagnostics n = row_count;
  if c.status = 'draft' then update public.ad_campaigns set status = 'active', updated_at = now() where id = c.id; end if;
  return jsonb_build_object('ok', true, 'status', case when c.status = 'draft' then 'active' else c.status end, 'submitted', n,
                            'serving', private.setting_bool('features.ads', false));
end $function$;

-- ── L-1 / L-4 column privileges ──
revoke select on public.businesses from authenticated;
grant select (id, name, status, status_reason, is_test, created_by, created_at, updated_at) on public.businesses to authenticated;
revoke select on public.ad_creatives from authenticated;
grant select (id, campaign_id, owner_id, format, headline, body, media_url, cta_label, destination_url, in_app_target, created_at,
              business_id, review_status, rejection_reason, reviewed_at, submitted_at, status, updated_at) on public.ad_creatives to authenticated;

-- ── L-2 ──
CREATE OR REPLACE FUNCTION public.business_invitation_respond(_invitation uuid, _accept boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); i public.business_invitations;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into i from public.business_invitations x where x.id = _invitation and x.invitee_id = v and x.status = 'pending' for update;
  if i.id is null then raise exception 'invitation not found' using errcode = 'P0002'; end if;
  if coalesce(_accept, false) then
    if not private.is_active_user(v) then raise exception 'permission denied: your account is restricted' using errcode = '42501'; end if;
    if not exists (select 1 from public.businesses b where b.id = i.business_id and b.status = 'active') then
      raise exception 'this business is not active' using errcode = '42501';
    end if;
    -- the invitation is only as good as its inviter: still a member who may grant this role
    if not exists (select 1 from public.business_members m where m.business_id = i.business_id and m.user_id = i.invited_by
                    and private.business_can_grant(m.role, i.role)) then
      update public.business_invitations set status = 'revoked', responded_at = now() where id = i.id;
      raise exception 'this invitation is no longer valid' using errcode = '42501';
    end if;
    insert into public.business_members (business_id, user_id, role, added_by) values (i.business_id, v, i.role, i.invited_by)
    on conflict (business_id, user_id) do nothing;
  end if;
  update public.business_invitations set status = case when coalesce(_accept, false) then 'accepted' else 'declined' end, responded_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'business_id', i.business_id, 'accepted', coalesce(_accept, false));
end $function$;

-- ── L-3 / L-4 export ──
CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); result jsonb; extra jsonb;
begin
  if v is null then return null; end if;
  result := jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u where u.id = v),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v),
    'privacy_settings', (select to_jsonb(s) from public.privacy_settings s where s.user_id = v),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n where n.user_id = v),
    'transmissions', coalesce((select jsonb_agg(to_jsonb(t) - 'search_tsv' - 'moderated_by' order by t.created_at) from public.transmissions t where t.author_id = v), '[]'),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', r.transmission_id, 'type', r.type, 'variant', r.variant, 'created_at', r.created_at)) from public.reactions r where r.user_id = v), '[]'),
    'following', coalesce((select jsonb_agg(jsonb_build_object('id', f.following_id, 'since', f.created_at)) from public.follows f where f.follower_id = v), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('id', f.follower_id, 'since', f.created_at)) from public.follows f where f.following_id = v), '[]'),
    'follow_requests_sent', coalesce((select jsonb_agg(jsonb_build_object('target', r.target_id, 'at', r.created_at)) from public.follow_requests r where r.requester_id = v), '[]'),
    'blocks', coalesce((select jsonb_agg(b.blocked_id) from public.blocks b where b.blocker_id = v), '[]'),
    'mutes', coalesce((select jsonb_agg(jsonb_build_object('type', m.target_type, 'target', m.target)) from public.mutes m where m.muter_id = v), '[]'),
    'communities', coalesce((select jsonb_agg(jsonb_build_object('community_id', c.community_id, 'role', c.role, 'since', c.created_at)) from public.community_members c where c.user_id = v), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at)) from public.reports r where r.reporter_id = v), '[]'),
    'appeals', coalesce((select jsonb_agg(to_jsonb(a) - 'decided_by') from public.moderation_appeals a where a.user_id = v), '[]'),
    'messages_note', 'Direct messages are end-to-end encrypted; the server only holds ciphertext, exported here as stored.',
    'messages', coalesce((select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'created_at', m.created_at, 'ciphertext', m.ciphertext, 'nonce', m.nonce)) from public.messages m where m.sender_id = v), '[]'),
    'oracle_messages', coalesce((select jsonb_agg(jsonb_build_object('role', o.role, 'content', o.content, 'created_at', o.created_at)) from public.oracle_messages o where o.user_id = v), '[]'),
    'avatar', (select to_jsonb(a) from public.avatars a where a.user_id = v limit 1),
    'lesson_progress', coalesce((select jsonb_agg(to_jsonb(l) - 'user_id') from public.lesson_progress l where l.user_id = v), '[]'),
    'academy_unlocks', coalesce((select jsonb_agg(jsonb_build_object('channel_id', c.channel_id, 'since', c.created_at)) from public.channel_members c where c.user_id = v), '[]'),
    'game_scores', coalesce((select jsonb_agg(jsonb_build_object('game', g.game, 'score', g.score, 'at', g.created_at)) from public.game_scores g where g.user_id = v), '[]'),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'acquired_at', i.acquired_at)) from public.user_inventory i where i.user_id = v), '[]'),
    'missions', coalesce((select jsonb_agg(to_jsonb(um) - 'user_id') from public.user_missions um where um.user_id = v), '[]'),
    'dating_profile', (select to_jsonb(d) - 'user_id' from public.dating_profiles d where d.user_id = v),
    'dating_likes_sent', coalesce((select jsonb_agg(jsonb_build_object('likee', d.likee, 'at', d.created_at)) from public.dating_likes d where d.liker = v), '[]'),
    'membership_waitlist', coalesce((select jsonb_agg(jsonb_build_object('tier', w.tier, 'at', w.created_at)) from public.membership_waitlist w where w.user_id = v), '[]'),
    'activity_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'actions', d.actions)) from public.user_activity_days d where d.user_id = v), '[]'));

  -- ── Phase 2: personal area ──
  result := result || jsonb_build_object(
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('type', n.type, 'created_at', n.created_at, 'read', n.read, 'actor_id', n.actor_id,
                                 'entity_type', n.entity_type, 'entity_id', n.entity_id, 'payload', n.payload) order by n.created_at)
                               from public.notifications n where n.user_id = v), '[]'),
    'insights_note', 'insights_daily holds daily totals about your own content (counts only). Alienbook does not store who visited your profile.',
    'insights_daily', coalesce((select jsonb_agg(to_jsonb(i) - 'user_id' order by i.day) from public.insights_daily i where i.user_id = v), '[]'),
    'post_views', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', pv.transmission_id, 'at', pv.created_at) order by pv.created_at)
                              from public.post_views pv where pv.viewer_id = v), '[]'),
    'follow_requests_received', coalesce((select jsonb_agg(jsonb_build_object('requester', r.requester_id, 'at', r.created_at)) from public.follow_requests r where r.target_id = v), '[]'));

  -- ── Phase 2: other workstreams' tables (present only when their migration is installed) ──
  if to_regclass('public.story_views') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''transmission_id'', s.transmission_id, ''at'', s.viewed_at) order by s.viewed_at), ''[]'') from public.story_views s where s.viewer_id = $1'
      into extra using v;
    result := result || jsonb_build_object('story_views', extra);
  end if;

  if to_regclass('public.key_backups') is not null then
    -- that a backup exists and when it was made; never the wrapped key, its verifier or KDF parameters
    -- (an allow-list over the row, so a column the messaging workstream adds later is never exported by accident)
    execute $q$
      select coalesce(jsonb_agg((select jsonb_object_agg(e.key, e.value) from jsonb_each(to_jsonb(k)) e
                                  where e.key in ('method', 'version', 'key_fingerprint', 'created_at', 'updated_at'))), '[]'::jsonb)
        from public.key_backups k where k.user_id = $1 $q$
      into extra using v;
    result := result || jsonb_build_object('message_key_backups', extra);
  end if;

  -- Support desk (20261130000300): that workstream owns the shape — the caller's requests with the public
  -- thread; internal notes, assignees and staff identities never leave the desk.
  if to_regprocedure('private.support_export(uuid)') is not null then
    execute 'select private.support_export($1)' into extra using v;
    result := result || jsonb_build_object('support_requests', coalesce(extra, '[]'::jsonb));
  end if;

  -- Business Manager (20261130000200): which businesses I belong to and my role there. The business's own
  -- records (billing, campaigns, invoices) belong to the business and are exported from Business Manager.
  if to_regclass('public.business_members') is not null and to_regclass('public.businesses') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('business_id', m.business_id, 'business', b.name, 'role', m.role, 'since', m.created_at)
                                order by m.created_at), '[]'::jsonb)
        from public.business_members m left join public.businesses b on b.id = m.business_id
       where m.user_id = $1 $q$
      into extra using v;
    result := result || jsonb_build_object('business_memberships', extra);
  end if;
  if to_regclass('public.business_invitations') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('business_id', i.business_id, 'role', i.role, 'status', i.status, 'at', i.created_at)
                                order by i.created_at), '[]'::jsonb)
        from public.business_invitations i where i.invitee_id = $1 and i.status = 'pending' $q$
      into extra using v;
    -- open invitations (accepted ones are memberships above); index idx_business_invitations_invitee
    result := result || jsonb_build_object('business_invitations_pending', extra);
  end if;
  -- Ads seen by me (Business/Ads, 20261130000200): only what describes my own activity. Never the advertiser's
  -- cost, billing flags, invalid-click reasons or staff resolution notes. Each query uses a (user_id|reporter_id,
  -- created_at) index.
  if to_regclass('public.ad_hidden') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', h.campaign_id, ''at'', h.created_at) order by h.created_at), ''[]'') from public.ad_hidden h where h.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ads_hidden', extra);
  end if;
  if to_regclass('public.ad_reports') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''creative_id'', r.creative_id, ''reason'', r.reason, ''details'', r.details, ''status'', r.status,
                                  ''at'', r.created_at, ''resolved_at'', r.resolved_at) order by r.created_at), ''[]'') from public.ad_reports r where r.reporter_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ads_reported', extra);
  end if;
  if to_regclass('public.ad_impressions') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', i.campaign_id, ''creative_id'', i.creative_id, ''at'', i.created_at) order by i.created_at), ''[]'') from public.ad_impressions i where i.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ad_impressions', extra);
  end if;
  if to_regclass('public.ad_clicks') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''campaign_id'', c.campaign_id, ''creative_id'', c.creative_id, ''at'', c.created_at) order by c.created_at), ''[]'') from public.ad_clicks c where c.user_id = $1'
      into extra using v;
    result := result || jsonb_build_object('ad_clicks', extra);
  end if;

  if to_regclass('public.ad_accounts') is not null
     and exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'ad_accounts' and c.column_name = 'owner_id') then
    -- only accounts of businesses where the being still holds a billing role (balances are business data)
    execute 'select coalesce(jsonb_agg(to_jsonb(a)), ''[]'') from public.ad_accounts a
              join public.business_members m on m.business_id = a.business_id and m.user_id = $1
             where m.role in (''owner'', ''admin'', ''finance'')' into extra using v;
    result := result || jsonb_build_object('ad_accounts', extra);
  end if;

  return result;
end $function$;

-- ── L-5 ──
CREATE OR REPLACE FUNCTION public.admin_ranking_preview(_handle text, _kind text DEFAULT 'best'::text, _limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := private.admin_require(array['super_admin', 'admin']); target uuid; res jsonb;
begin
  select id into target from public.profiles where lower(handle) = lower(btrim(coalesce(_handle, ''), '@ '));
  if target is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if coalesce(_kind, 'best') not in ('best', 'foryou') then raise exception 'preview is available for the For you feed' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', (r.post).id,
           'excerpt', case when (r.post).visibility = 'public' and (r.post).community_id is null and not pr.is_protected
                           then left((r.post).content, 140) else '[limited audience — open the post to review it]' end,
           'author_handle', pr.handle, 'author_display', pr.display_name, 'created_at', (r.post).created_at,
           'score', round(r.score::numeric, 4), 'position', row_n, 'reason', r.reason, 'source', r.source, 'parts', r.parts) order by row_n), '[]'::jsonb)
    into res
    from (select fy.*, row_number() over (order by fy.pos) as row_n from private.for_you(target, true, true) fy
           order by fy.pos limit least(greatest(coalesce(_limit, 20), 1), 100)) r
    join public.profiles pr on pr.id = (r.post).author_id;
  perform private.admin_audit('ranking_preview', 'profile', target::text, jsonb_build_object('handle', btrim(_handle, '@ '), 'kind', coalesce(_kind, 'best')));
  return res;
end $function$;
