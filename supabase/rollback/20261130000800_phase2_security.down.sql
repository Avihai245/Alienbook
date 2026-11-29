-- Rollback of 20261130000800: restores the previous function bodies, policies and grants. New columns/settings are kept (no data loss).
CREATE OR REPLACE FUNCTION private.own_post_media(_url text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select _url ~ ('^https?://[^[:space:]/?#]+/storage/v1/object/public/post-media/'
                 || coalesce((select auth.uid())::text, '-') || '/[A-Za-z0-9._-]+$');
$function$;
drop policy if exists "post-media owner update" on storage.objects;
create policy "post-media owner update" on storage.objects for update to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE OR REPLACE FUNCTION private.ad_creatives_rereview()
 RETURNS trigger
 LANGUAGE plpgsql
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
  new.updated_at := now();
  return new;
end $function$;
CREATE OR REPLACE FUNCTION private.ad_eligible(_viewer uuid, _limit integer, _exclude uuid[], _only_ad uuid)
 RETURNS TABLE(ad_id uuid, campaign_id uuid, business_id uuid, score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with v as (
    select p.id, p.species::text as sp, lower(coalesce(p.location, '')) as loc
      from public.profiles p where p.id = _viewer and not p.is_demo and p.account_status = 'active'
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
       and (t.campaign_id is null or (
             (cardinality(t.species) = 0 or v.sp = any (t.species))
         and (cardinality(t.communities) = 0 or exists (select 1 from public.community_members m where m.user_id = v.id and m.community_id = any (t.communities)))
         and (cardinality(t.hashtags) = 0 or exists (select 1 from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
                                                      where x.author_id = v.id and x.created_at > now() - interval '90 days' and h.tag = any (t.hashtags)))
         and (cardinality(t.locations) = 0 or exists (select 1 from unnest(t.locations) l where strpos(v.loc, l) > 0))))
       and not exists (select 1 from public.business_members m where m.business_id = c.business_id and m.user_id = v.id)
       and not exists (select 1 from public.ad_hidden h where h.user_id = v.id and h.campaign_id = c.id)
       and (select count(*) from public.ad_impressions i where i.user_id = v.id and i.campaign_id = c.id and i.created_at >= k.day_start) < k.cap
  ), picked as (
    select distinct on (cand.business_id) ad.id as ad_id, cand.id as campaign_id, cand.business_id, cand.score
      from cand
      join lateral (select cr.id from public.ad_creatives cr
                     where cr.campaign_id = cand.id and cr.review_status = 'approved' and cr.status = 'active' and cr.format = 'feed'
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
           and (cardinality(ha) = 0 or exists (select 1 from public.transmissions x join public.transmission_hashtags h on h.transmission_id = x.id
                                               where x.author_id = p.id and x.created_at > now() - interval '90 days' and h.tag = any (ha)))
           and (cardinality(lo) = 0 or exists (select 1 from unnest(lo) l where strpos(lower(coalesce(p.location, '')), l) > 0))),
         count(*)
    into n, total
    from public.profiles p
   where not p.is_demo and p.account_status = 'active'
     and not exists (select 1 from public.business_members bm where bm.business_id = _business and bm.user_id = p.id);
  return jsonb_build_object('reach', n, 'total', total);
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
    insert into public.business_members (business_id, user_id, role, added_by) values (i.business_id, v, i.role, i.invited_by)
    on conflict (business_id, user_id) do nothing;
  end if;
  update public.business_invitations set status = case when coalesce(_accept, false) then 'accepted' else 'declined' end, responded_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'business_id', i.business_id, 'accepted', coalesce(_accept, false));
end $function$;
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
    'transmissions', coalesce((select jsonb_agg(to_jsonb(t) - 'search_tsv' order by t.created_at) from public.transmissions t where t.author_id = v), '[]'),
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
    execute 'select coalesce(jsonb_agg(to_jsonb(a)), ''[]'') from public.ad_accounts a where a.owner_id = $1' into extra using v;
    result := result || jsonb_build_object('ad_accounts', extra);
  end if;

  return result;
end $function$;
CREATE OR REPLACE FUNCTION public.admin_ranking_preview(_handle text, _kind text DEFAULT 'best'::text, _limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := private.admin_require(array['super_admin', 'admin']); target uuid; res jsonb;
begin
  select id into target from public.profiles where lower(handle) = lower(btrim(coalesce(_handle, ''), '@ '));
  if target is null then raise exception 'being not found' using errcode = 'P0002'; end if;
  if coalesce(_kind, 'best') not in ('best', 'foryou') then raise exception 'preview is available for the For you feed' using errcode = '22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', (r.post).id, 'excerpt', left((r.post).content, 140),
           'author_handle', pr.handle, 'author_display', pr.display_name, 'created_at', (r.post).created_at,
           'score', round(r.score::numeric, 4), 'position', row_n, 'reason', r.reason, 'source', r.source, 'parts', r.parts) order by row_n), '[]'::jsonb)
    into res
    from (select fy.*, row_number() over (order by fy.pos) as row_n from private.for_you(target, true, true) fy
           order by fy.pos limit least(greatest(coalesce(_limit, 20), 1), 100)) r
    join public.profiles pr on pr.id = (r.post).author_id;
  return res;
end $function$;
grant select on public.businesses to authenticated;
grant select on public.ad_creatives to authenticated;
drop trigger if exists ad_targeting_size on public.ad_targeting;
drop function if exists private.ad_targeting_size();
drop function if exists private.ad_audience_size(uuid, text[], uuid[], text[], text[]);
drop function if exists private.ad_public_hashtag_user(uuid, text[]);
drop function if exists private.ad_viewer_established(uuid);
drop function if exists private.ad_media_intact(text, uuid, text);
drop function if exists private.request_public_host();
drop function if exists private.post_media_name(text);
