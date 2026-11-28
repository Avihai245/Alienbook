-- Rollback for 20261129000750_extras.sql (local stack). Restores the pre-migration definitions, policies and grants.
-- Data in the new tables (game_catalog, membership_waitlist, dating_*) is dropped. Game scores for games that
-- were not in the original game list are deleted so the original check constraint can be restored.

-- ── grants on new functions are dropped with the functions ──
drop function if exists public.submit_game_score(text, integer);
drop function if exists public.game_leaderboard(text, integer);
drop function if exists public.my_game_bests();
drop function if exists public.ensure_invite_code();
drop function if exists public.my_referrals(integer);
drop function if exists public.creator_analytics(integer);
drop function if exists public.dating_summary();
drop function if exists public.dating_deck(integer, text, text);
drop function if exists public.dating_like(uuid);
drop function if exists public.dating_pass(uuid);
drop function if exists public.dating_undo(uuid);
drop function if exists public.dating_unmatch(uuid);
drop function if exists public.dating_matches();
drop function if exists public.ad_submit_for_review(uuid);
drop function if exists public.ad_set_paused(uuid, boolean);
drop function if exists public.ad_review_decide(uuid, text, text);

-- ── Soul Match ──
drop trigger if exists blocks_after_insert_dating on public.blocks;
drop function if exists private.dating_after_block();
drop function if exists private.dating_card(public.dating_profiles, uuid);
drop table if exists public.dating_passes;
drop table if exists public.dating_likes;
drop table if exists public.dating_profiles;
drop function if exists private.dating_profiles_before_write();
drop function if exists private.dating_profiles_after_delete();
drop function if exists private.dating_visible_to(uuid, uuid);

-- ── Membership waitlist ──
drop table if exists public.membership_waitlist;

-- ── Games ──
alter table public.game_scores drop constraint if exists game_scores_game_fkey;
delete from public.game_scores where game not in ('snake','n2048','blocks','runner','flappy','match3','meteor','memory','stacker','reaction');
do $$ begin
  alter table public.game_scores add constraint game_scores_game_check
    check (game = any (array['snake','n2048','blocks','runner','flappy','match3','meteor','memory','stacker','reaction']));
exception when duplicate_object then null; end $$;
drop index if exists public.idx_game_scores_user_created;
drop index if exists public.idx_game_scores_game_user;
drop table if exists public.game_catalog;
drop policy if exists "game_scores: self insert" on public.game_scores;
create policy "game_scores: self insert" on public.game_scores for insert to authenticated with check (user_id = (select auth.uid()));
grant insert (game, user_id, score) on public.game_scores to authenticated;
delete from public.app_settings where key in ('limits.game_scores_per_hour', 'limits.dating_likes_per_day');

-- ── Missions: original claim_mission (plain insert) ──
create or replace function public.claim_mission(_mission uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); m public.missions; prog integer; since timestamptz; bal integer;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select * into m from public.missions where id = _mission and is_active;
  if m.id is null then raise exception 'mission not found' using errcode = 'P0002'; end if;
  since := case m.type when 'daily' then date_trunc('day', now()) when 'weekly' then date_trunc('week', now()) else '-infinity'::timestamptz end;
  perform pg_advisory_xact_lock(hashtext(v::text || m.id::text));
  if exists (select 1 from public.user_missions where user_id = v and mission_id = m.id and claimed and completed_at >= since) then
    raise exception 'already claimed for this period' using errcode = '23505';
  end if;
  prog := private.mission_progress(v, m.requirement_type, m.type);
  if prog < m.requirement_value then raise exception 'mission not complete yet' using errcode = '22023'; end if;
  insert into public.user_missions (user_id, mission_id, progress, completed, claimed, completed_at) values (v, m.id, prog, true, true, now());
  update public.profiles set starseeds_balance = starseeds_balance + coalesce(m.reward_starseeds, 0),
                             starseeds_lifetime = starseeds_lifetime + coalesce(m.reward_starseeds, 0)
   where id = v returning starseeds_balance into bal;
  return jsonb_build_object('ok', true, 'balance', bal, 'reward', m.reward_starseeds);
end $$;

-- ── Ads: triggers, policies, grants and original delivery functions ──
drop trigger if exists ad_creatives_after_write on public.ad_creatives;
drop trigger if exists ad_targeting_after_write on public.ad_targeting;
drop trigger if exists ad_accounts_before_write on public.ad_accounts;
drop trigger if exists ad_campaigns_before_write on public.ad_campaigns;
drop trigger if exists ad_creatives_before_write on public.ad_creatives;
drop trigger if exists ad_targeting_before_write on public.ad_targeting;
drop function if exists private.ad_content_after_write();
drop function if exists private.ad_mark_for_review(uuid);
drop function if exists private.ad_accounts_before_write();
drop function if exists private.ad_campaigns_before_write();
drop function if exists private.ad_creatives_before_write();
drop function if exists private.ad_targeting_before_write();

drop policy if exists "Owners create campaigns" on public.ad_campaigns;
create policy "Owners create campaigns" on public.ad_campaigns for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners write creatives" on public.ad_creatives;
create policy "Owners write creatives" on public.ad_creatives for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners update creatives" on public.ad_creatives;
create policy "Owners update creatives" on public.ad_creatives for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners write targeting" on public.ad_targeting;
create policy "Owners write targeting" on public.ad_targeting for insert to authenticated with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners update targeting" on public.ad_targeting;
create policy "Owners update targeting" on public.ad_targeting for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
drop policy if exists "Owners create own review row" on public.ad_reviews;
create policy "Owners create own review row" on public.ad_reviews for insert to authenticated
  with check (exists (select 1 from public.ad_campaigns c where c.id = ad_reviews.campaign_id and c.owner_id = (select auth.uid())));

grant insert, update, delete on public.ad_accounts, public.ad_campaigns, public.ad_creatives, public.ad_targeting,
  public.ad_reviews, public.ad_impressions, public.ad_clicks, public.ad_conversions to authenticated;

create or replace function public.serve_ads(_viewer_species text default null, _format text default 'feed', _limit integer default 3)
returns table(campaign_id uuid, creative_id uuid, objective text, format text, headline text, body text, media_url text, cta_label text, destination_url text, in_app_target text)
language sql stable security definer set search_path = 'public' as $$
  select c.id, cr.id, c.objective, cr.format, cr.headline, cr.body,
         cr.media_url, cr.cta_label, cr.destination_url, cr.in_app_target
  from public.ad_campaigns c
  join public.ad_creatives cr on cr.campaign_id = c.id and cr.format = _format
  left join public.ad_targeting t on t.campaign_id = c.id
  where c.status = 'active'
    and (c.start_date is null or c.start_date <= now())
    and (c.end_date is null or c.end_date >= now())
    and (c.lifetime_budget_cents = 0 or public.ad_campaign_spend_cents(c.id) < c.lifetime_budget_cents)
    and (t.species is null or coalesce(array_length(t.species, 1), 0) = 0 or (_viewer_species is not null and _viewer_species = any(t.species)))
  order by c.bid_cpm_cents desc, random()
  limit greatest(_limit, 0);
$$;

create or replace function public.record_ad_impression(_campaign uuid, _creative uuid, _viewer text) returns boolean
language plpgsql security definer set search_path = 'public' as $$
declare _inserted int; _budget bigint;
begin
  insert into public.ad_impressions(campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, _viewer, auth.uid())
  on conflict (campaign_id, viewer_id, day) do nothing;
  get diagnostics _inserted = row_count;
  if _inserted > 0 then
    select lifetime_budget_cents into _budget from public.ad_campaigns where id = _campaign;
    if _budget is not null and _budget > 0 and public.ad_campaign_spend_cents(_campaign) >= _budget then
      update public.ad_campaigns set status = 'ended', updated_at = now() where id = _campaign and status = 'active';
    end if;
  end if;
  return _inserted > 0;
end;
$$;

create or replace function public.record_ad_click(_campaign uuid, _creative uuid, _viewer text) returns void
language sql security definer set search_path = 'public' as $$
  insert into public.ad_clicks(campaign_id, creative_id, viewer_id, user_id)
  values (_campaign, _creative, _viewer, auth.uid());
$$;

create or replace function public.record_ad_conversion(_campaign uuid, _creative uuid, _viewer text, _value_cents bigint default 0) returns void
language sql security definer set search_path = 'public' as $$
  insert into public.ad_conversions(campaign_id, creative_id, viewer_id, user_id, value_cents)
  values (_campaign, _creative, _viewer, auth.uid(), coalesce(_value_cents, 0));
$$;

create or replace function public.estimate_ad_reach(_species text[] default '{}'::text[], _communities uuid[] default '{}'::uuid[]) returns bigint
language sql stable security definer set search_path = 'public' as $$
  select count(distinct p.id)::bigint
  from public.profiles p
  where (coalesce(array_length(_species, 1), 0) = 0 or p.species::text = any(_species))
    and (coalesce(array_length(_communities, 1), 0) = 0
         or exists (select 1 from public.community_members m where m.user_id = p.id and m.community_id = any(_communities)));
$$;

grant execute on function public.ad_campaign_stats(uuid), public.ad_account_stats(uuid), public.ad_campaign_timeseries(uuid, integer),
  public.estimate_ad_reach(text[], uuid[]), public.serve_ads(text, text, integer), public.record_ad_impression(uuid, uuid, text),
  public.record_ad_click(uuid, uuid, text), public.record_ad_conversion(uuid, uuid, text, bigint) to public, anon, authenticated;
