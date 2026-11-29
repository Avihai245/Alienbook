-- Alienbook production readiness — migration 4/8: RLS and grants (phase A)
-- Fixes, among others:
--  * followers-only transmissions (and replies under them) were readable by anyone (SELECT true)
--  * authors could rewrite their own counters (resonate_count…), created_at and author_id via PATCH
--  * any member could insert themselves into a community as 'mod'/'owner' (privilege escalation)
--  * self-awarded badges, fabricated purchases, free awards, free paid-channel unlocks
--  * anon held INSERT/UPDATE/DELETE/TRUNCATE privileges on every table (RLS was the only barrier)
--  * poll votes and Codex/Dissonance reactions exposed who did what
-- Phase A keeps the previous site working; phase B (migration 8) removes legacy client paths.
-- Rollback: supabase/rollback/20261129000300_rls_hardening.down.sql

-- ─────────────────────────── table privileges ───────────────────────
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- ─────────────────────────── is_admin() now RBAC ────────────────────
create or replace function public.is_admin(_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role(_uid, array['super_admin','admin'])
     and (_uid is distinct from (select auth.uid()) or private.mfa_ok());
$$;

-- ───────────────────────────── transmissions ────────────────────────
drop policy if exists "transmissions_select" on public.transmissions;
drop policy if exists "transmissions_insert" on public.transmissions;
drop policy if exists "update_transmissions" on public.transmissions;
drop policy if exists "transmissions_delete" on public.transmissions;
drop policy if exists "Mods moderate community posts" on public.transmissions;
drop policy if exists "Mods delete community posts" on public.transmissions;

drop policy if exists "transmissions: visible to viewer" on public.transmissions;
create policy "transmissions: visible to viewer" on public.transmissions for select to anon, authenticated using (
  author_id = (select auth.uid())
  or (
    moderation_state = 'visible'
    and (expires_at is null or expires_at > now())
    and (community_id is null or private.community_readable(community_id))
    and (
      (visibility = 'public' and not private.author_is_protected(root_author_id))
      or root_author_id = (select auth.uid())
      or private.viewer_follows(root_author_id)
    )
    and not private.viewer_blocked_with(author_id)
  )
);
drop policy if exists "transmissions: authors insert" on public.transmissions;
create policy "transmissions: authors insert" on public.transmissions for insert to authenticated
  with check (author_id = (select auth.uid()));
drop policy if exists "transmissions: authors edit" on public.transmissions;
create policy "transmissions: authors edit" on public.transmissions for update to authenticated
  using (author_id = (select auth.uid()) and deleted_at is null)
  with check (author_id = (select auth.uid()));
drop policy if exists "transmissions: authors delete" on public.transmissions;
create policy "transmissions: authors delete" on public.transmissions for delete to authenticated
  using (author_id = (select auth.uid()));

revoke insert, update on public.transmissions from authenticated;
grant insert (id, author_id, content, media_urls, frequency_tag, parent_id, visibility, community_id, flair_id,
              post_type, link_url, is_burst, expires_at, quote_of) on public.transmissions to authenticated;
grant update (content, media_urls, frequency_tag, visibility, link_url, pinned, flair_id) on public.transmissions to authenticated;

-- ───────────────────────────── reactions ────────────────────────────
drop policy if exists "reactions_select" on public.reactions;
drop policy if exists "reactions_all" on public.reactions;
drop policy if exists "delete_reactions" on public.reactions;
drop policy if exists "insert_reactions" on public.reactions;
drop policy if exists "reactions: readable with their transmission" on public.reactions;
create policy "reactions: readable with their transmission" on public.reactions for select to anon, authenticated using (
  user_id = (select auth.uid())
  or (type in ('resonate','activate','transmit') and private.can_view_transmission(transmission_id, (select auth.uid())))
);
drop policy if exists "reactions: own insert" on public.reactions;
create policy "reactions: own insert" on public.reactions for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "reactions: own update" on public.reactions;
create policy "reactions: own update" on public.reactions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "reactions: own delete" on public.reactions;
create policy "reactions: own delete" on public.reactions for delete to authenticated using (user_id = (select auth.uid()));
revoke insert, update on public.reactions from authenticated;
grant insert (user_id, transmission_id, type, variant) on public.reactions to authenticated;
grant update (variant) on public.reactions to authenticated;

-- ───────────────────────────── follows ──────────────────────────────
drop policy if exists "follows_all" on public.follows;
drop policy if exists "insert_follows" on public.follows;
drop policy if exists "follows_select" on public.follows;
drop policy if exists "follows: social graph" on public.follows;
create policy "follows: social graph" on public.follows for select to anon, authenticated using (
  (not private.author_is_protected(following_id) and not private.author_is_protected(follower_id))
  or follower_id = (select auth.uid()) or following_id = (select auth.uid())
  or private.viewer_follows(following_id) or private.viewer_follows(follower_id)
);
drop policy if exists "follows: follow as yourself" on public.follows;
create policy "follows: follow as yourself" on public.follows for insert to authenticated with check (follower_id = (select auth.uid()));
drop policy if exists "follows: unfollow or remove follower" on public.follows;
create policy "follows: unfollow or remove follower" on public.follows for delete to authenticated
  using (follower_id = (select auth.uid()) or following_id = (select auth.uid()));
revoke insert, update on public.follows from authenticated;
grant insert (follower_id, following_id) on public.follows to authenticated;

alter table public.follow_requests enable row level security;
drop policy if exists "follow_requests: parties read" on public.follow_requests;
create policy "follow_requests: parties read" on public.follow_requests for select to authenticated
  using (requester_id = (select auth.uid()) or target_id = (select auth.uid()));
drop policy if exists "follow_requests: parties remove" on public.follow_requests;
create policy "follow_requests: parties remove" on public.follow_requests for delete to authenticated
  using (requester_id = (select auth.uid()) or target_id = (select auth.uid()));

-- ─────────────────────── blocks, mutes, privacy ─────────────────────
revoke insert, update on public.blocks from authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;
revoke insert, update on public.mutes from authenticated;
grant insert (muter_id, target_type, target) on public.mutes to authenticated;

-- ─────────────────────────── notifications ──────────────────────────
-- (The legacy client insert policy is removed in phase B together with the old frontend.)
drop policy if exists "notifications_update" on public.notifications;
drop policy if exists "notifications: own mark read" on public.notifications;
create policy "notifications: own mark read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "notifications: own delete" on public.notifications;
create policy "notifications: own delete" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.notifications from authenticated;
grant update (read, read_at) on public.notifications to authenticated;

alter table public.notification_preferences enable row level security;
drop policy if exists "notification_preferences: own" on public.notification_preferences;
create policy "notification_preferences: own" on public.notification_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ─────────────────────────── mentions & tags ────────────────────────
alter table public.mentions enable row level security;
drop policy if exists "mentions: with their transmission" on public.mentions;
create policy "mentions: with their transmission" on public.mentions for select to anon, authenticated
  using (private.can_view_transmission(transmission_id, (select auth.uid())));
alter table public.transmission_hashtags enable row level security;
drop policy if exists "hashtags: with their transmission" on public.transmission_hashtags;
create policy "hashtags: with their transmission" on public.transmission_hashtags for select to anon, authenticated
  using (private.can_view_transmission(transmission_id, (select auth.uid())));
alter table public.transmission_revisions enable row level security;
drop policy if exists "revisions: author reads history" on public.transmission_revisions;
create policy "revisions: author reads history" on public.transmission_revisions for select to authenticated
  using (exists (select 1 from public.transmissions t where t.id = transmission_id and t.author_id = (select auth.uid())));
alter table public.link_previews enable row level security;
drop policy if exists "link_previews: public cache" on public.link_previews;
create policy "link_previews: public cache" on public.link_previews for select to anon, authenticated using (true);

-- ───────────────────── reports, moderation, appeals ─────────────────
revoke insert, update on public.reports from authenticated;
grant insert (reporter_id, target_type, target_id, reason, details) on public.reports to authenticated;
alter table public.moderation_actions enable row level security;   -- staff read through admin RPCs only
alter table public.moderation_appeals enable row level security;
drop policy if exists "appeals: own read" on public.moderation_appeals;
create policy "appeals: own read" on public.moderation_appeals for select to authenticated using (user_id = (select auth.uid()));

-- ─────────────────────────── communities ────────────────────────────
drop policy if exists "Memberships readable by all" on public.community_members;
drop policy if exists "community_members: visible with community" on public.community_members;
create policy "community_members: visible with community" on public.community_members for select to anon, authenticated
  using (private.community_readable(community_id) or user_id = (select auth.uid()));
revoke insert, update on public.community_members from authenticated;
grant insert (community_id, user_id) on public.community_members to authenticated;
grant update (role) on public.community_members to authenticated;
revoke insert, update on public.communities from authenticated;
grant insert (slug, name, description, topic, visibility, cover_url, avatar_url, accent, owner_id) on public.communities to authenticated;
grant update (name, description, topic, visibility, cover_url, avatar_url, accent) on public.communities to authenticated;

alter table public.community_bans enable row level security;
drop policy if exists "community_bans: mods and the banned being" on public.community_bans;
create policy "community_bans: mods and the banned being" on public.community_bans for select to authenticated
  using (user_id = (select auth.uid()) or public.is_community_mod(community_id, (select auth.uid())));
alter table public.community_join_requests enable row level security;
drop policy if exists "join_requests: requester and mods read" on public.community_join_requests;
create policy "join_requests: requester and mods read" on public.community_join_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_community_mod(community_id, (select auth.uid())));
drop policy if exists "join_requests: request as yourself" on public.community_join_requests;
create policy "join_requests: request as yourself" on public.community_join_requests for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.is_community_banned(community_id, (select auth.uid())));
drop policy if exists "join_requests: requester or mods remove" on public.community_join_requests;
create policy "join_requests: requester or mods remove" on public.community_join_requests for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_community_mod(community_id, (select auth.uid())));

-- ───────────────────────────── messaging ────────────────────────────
-- Remove duplicated legacy policies (identical rules exist under the "x: y" names).
drop policy if exists "conversation_members_select" on public.conversation_members;
drop policy if exists "conversation_members_update" on public.conversation_members;
drop policy if exists "conversations_select" on public.conversations;
drop policy if exists "conversations_update" on public.conversations;
drop policy if exists "messages_insert" on public.messages;
drop policy if exists "messages_select" on public.messages;
revoke update on public.conversation_members from authenticated;
grant update (last_read_at, request_state, encrypted_key) on public.conversation_members to authenticated;
revoke update on public.conversations from authenticated;
grant update (title) on public.conversations to authenticated;
revoke insert, update on public.messages from authenticated;
grant insert (id, conversation_id, sender_id, ciphertext, nonce, media_path, media_nonce, media_type) on public.messages to authenticated;

create or replace function private.conversation_members_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare creator uuid; ctype text; dm text;
begin
  if private.is_trusted() then return new; end if;
  select created_by, type into creator, ctype from public.conversations where id = new.conversation_id;
  new.joined_at := now(); new.last_read_at := now();
  if new.user_id = creator then new.request_state := 'accepted'; return new; end if;
  if private.is_blocked_pair(creator, new.user_id) then raise exception 'you cannot message this being' using errcode = '42501'; end if;
  dm := coalesce(private.who_can(new.user_id, 'dm'), 'everyone');
  if dm = 'nobody' then raise exception 'this being does not accept messages' using errcode = '42501'; end if;
  if dm in ('following', 'followed') and not private.follows(new.user_id, creator) then
    raise exception 'this being only accepts messages from beings they follow' using errcode = '42501';
  end if;
  new.request_state := case when private.follows(new.user_id, creator) then 'accepted' else 'pending' end;
  return new;
end $$;
drop trigger if exists conversation_members_before_insert on public.conversation_members;
create trigger conversation_members_before_insert before insert on public.conversation_members for each row execute function private.conversation_members_before_insert();

-- ───────────────────── economy-adjacent exploits ────────────────────
drop policy if exists "user_badges_insert" on public.user_badges;           -- badges are awarded, not self-granted
drop policy if exists "purchases_insert" on public.purchases;               -- purchases are recorded by RPCs
drop policy if exists "Users give awards" on public.award_gifts;            -- awards go through give_award() which charges the cost
drop policy if exists "Members join channels" on public.channel_members;
drop policy if exists "channel_members: join free channels" on public.channel_members;
create policy "channel_members: join free channels" on public.channel_members for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.channels c where c.id = channel_id and c.price = 0));
drop policy if exists "user_missions_all" on public.user_missions;          -- progress is computed by my_missions()
revoke insert, update, delete on public.user_badges, public.purchases, public.award_gifts, public.user_missions from authenticated;

do $$ begin
  alter table public.game_scores add constraint game_scores_score_range check (score between 0 and 10000000) not valid;
exception when duplicate_object then null; end $$;
revoke insert on public.game_scores from authenticated;
grant insert (game, user_id, score) on public.game_scores to authenticated;

-- ────────────────────────────── polls ───────────────────────────────
drop policy if exists "Poll votes readable by all" on public.poll_votes;
drop policy if exists "poll_votes: own read" on public.poll_votes;
create policy "poll_votes: own read" on public.poll_votes for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users cast poll votes" on public.poll_votes;
drop policy if exists "poll_votes: vote on visible open polls" on public.poll_votes;
create policy "poll_votes: vote on visible open polls" on public.poll_votes for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.polls p join public.poll_options o on o.poll_id = p.id
               where p.id = poll_id and o.id = option_id and (p.closes_at is null or p.closes_at > now())
                 and private.can_view_transmission(p.transmission_id, (select auth.uid())))
);
drop policy if exists "Polls readable by all" on public.polls;
drop policy if exists "polls: with their transmission" on public.polls;
create policy "polls: with their transmission" on public.polls for select to anon, authenticated
  using (private.can_view_transmission(transmission_id, (select auth.uid())));
drop policy if exists "Options readable by all" on public.poll_options;
drop policy if exists "poll_options: with their poll" on public.poll_options;
create policy "poll_options: with their poll" on public.poll_options for select to anon, authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and private.can_view_transmission(p.transmission_id, (select auth.uid()))));

-- ─────────────────────────── settings & admin ───────────────────────
alter table public.app_settings enable row level security;
drop policy if exists "app_settings: public flags" on public.app_settings;
create policy "app_settings: public flags" on public.app_settings for select to anon, authenticated using (is_public);
alter table public.admin_audit_log enable row level security;                -- read through admin RPCs only
alter table public.user_activity_days enable row level security;             -- aggregated through admin RPCs only
revoke all on public.admin_audit_log, public.user_activity_days from anon, authenticated;

-- rank_feed (legacy, SECURITY DEFINER) must not surface private-community or protected posts.
create or replace function public.rank_feed(_viewer uuid default null, _limit integer default 60, _sort text default 'foryou')
returns table(transmission_id uuid, score numeric, reason text)
language sql stable security definer set search_path = public as $$
  select t.id,
         ((coalesce(t.resonate_count,0) + coalesce(t.activate_count,0)*1.5 + coalesce(t.transmit_count,0)*2 + t.reply_count*1.5 - coalesce(t.dissonance_count,0))
           * power(0.5, greatest(extract(epoch from (now() - t.created_at)) / 3600.0, 0) / 18.0))::numeric as score,
         'engagement'::text
    from public.transmissions t
   where t.parent_id is null and t.visibility = 'public' and t.moderation_state = 'visible' and t.deleted_at is null
     and (t.expires_at is null or t.expires_at > now())
     and not private.author_is_protected(t.author_id)
     and (t.community_id is null or exists (select 1 from public.communities c where c.id = t.community_id and c.visibility <> 'private'))
   order by case when _sort = 'new' then extract(epoch from t.created_at) else 0 end desc, 2 desc
   limit greatest(1, least(_limit, 200));
$$;

-- record_post_view: count each signed-in being once per post per UTC day; guests are not counted.
create or replace function public.record_post_view(_tid uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare c integer; uid uuid := auth.uid();
begin
  if _tid is null then return 0; end if;
  if uid is not null and private.can_view_transmission(_tid, uid) and not exists (
       select 1 from public.post_views v where v.transmission_id = _tid and v.viewer_id = uid
          and v.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc') then
    insert into public.post_views(transmission_id, viewer_id) values (_tid, uid);
  end if;
  select count(*) into c from public.post_views where transmission_id = _tid;
  return c;
end $$;
create index if not exists idx_post_views_tid_viewer on public.post_views (transmission_id, viewer_id, created_at desc);
