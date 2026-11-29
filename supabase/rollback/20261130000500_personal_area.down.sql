-- Rollback of 20261130000500_personal_area.sql.
-- Restores the previous behaviour of every function the migration replaced and removes its triggers and new
-- RPCs. Data is kept: public.insights_daily, private.insights_state, private.profile_visit_tokens,
-- post_views.author_id, notifications.group_key / is_head and the new indexes stay in place (harmless without
-- the triggers) so that re-applying the migration loses nothing. Re-runnable.

-- ── triggers and trigger functions ──
drop trigger if exists post_views_set_author on public.post_views;
drop trigger if exists insights_reactions on public.reactions;
drop trigger if exists insights_transmissions_ins on public.transmissions;
drop trigger if exists insights_transmissions_upd on public.transmissions;
drop trigger if exists insights_transmissions_del on public.transmissions;
drop trigger if exists insights_follows on public.follows;
drop trigger if exists notifications_group_key on public.notifications;
drop trigger if exists notifications_head_sync on public.notifications;
drop trigger if exists notifications_head_sync_del on public.notifications;
drop function if exists private.post_views_set_author();
drop function if exists private.insights_reactions();
drop function if exists private.insights_transmissions();
drop function if exists private.insights_follows();
drop function if exists private.notifications_group_key();
drop function if exists private.notifications_head_sync();

-- ── new RPCs and helpers ──
drop function if exists public.post_insights(uuid);
drop function if exists public.record_profile_visit(text);
drop function if exists private.insights_refresh(uuid);
drop function if exists private.insights_bump(uuid, date, text, integer);

-- Events are not recorded while the triggers are gone: make the next forward run fold history in again
-- (the backfill only ever raises counters) and re-roll post views.
do $$ begin
  if to_regclass('private.insights_state') is not null then
    update private.insights_state set backfilled_at = null, views_through = null;
  end if;
end $$;
-- Without the triggers every row must count on its own again (the previous list showed one row per event).
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'is_head') then
    update public.notifications set is_head = true where not is_head;
  end if;
end $$;

-- ── previous function bodies (as installed before this migration) ──
CREATE OR REPLACE FUNCTION public.get_profile(_handle text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); p public.profiles;
begin
  select * into p from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if p.id is null then return null; end if;
  return private.profile_json(p) || jsonb_build_object(
    'viewer', jsonb_build_object(
      'is_me', coalesce(p.id = v, false),
      'following', private.follows(v, p.id),
      'followed_by', private.follows(p.id, v),
      'requested', exists (select 1 from public.follow_requests r where r.requester_id = v and r.target_id = p.id),
      'blocked', exists (select 1 from public.blocks b where b.blocker_id = v and b.blocked_id = p.id),
      'muted', exists (select 1 from public.mutes m where m.muter_id = v and m.target_type = 'being' and m.target = p.id::text),
      'can_view_posts', p.id = v or not p.is_protected or private.follows(v, p.id)),
    'pinned_id', (select t.id from public.transmissions t where t.author_id = p.id and t.pinned and t.parent_id is null limit 1));
end $function$;

CREATE OR REPLACE FUNCTION public.get_follow_list(_handle text, _kind text DEFAULT 'followers'::text, _before timestamp with time zone DEFAULT NULL::timestamp with time zone, _limit integer DEFAULT 40)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); pid uuid; items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  select id into pid from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if pid is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  with page as (
    select f.created_at, case when _kind = 'following' then f.following_id else f.follower_id end as uid from public.follows f
     where (case when _kind = 'following' then f.follower_id else f.following_id end) = pid
       and (_before is null or f.created_at < _before)
     order by f.created_at desc limit lim
  )
  select jsonb_agg(private.pj(x.uid) || jsonb_build_object('viewer_following', private.follows(v, x.uid), 'followed_at', x.created_at) order by x.created_at desc),
         count(*), min(x.created_at) into items, n, last_at from page x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
end $function$;

CREATE OR REPLACE FUNCTION public.get_notifications(_filter text DEFAULT 'all'::text, _before timestamp with time zone DEFAULT NULL::timestamp with time zone, _limit integer DEFAULT 40)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); items jsonb; n integer; lim integer := least(greatest(_limit, 1), 100); last_at timestamptz;
begin
  if v is null then return jsonb_build_object('items', '[]'::jsonb); end if;
  with page as (
    select x.* from public.notifications x
     where x.user_id = v and (_before is null or x.created_at < _before)
       and (_filter = 'all' or (_filter = 'mentions' and x.type in ('mention','reply','comment','quote')) or (_filter = 'unread' and not x.read))
     order by x.created_at desc limit lim
  )
  select jsonb_agg(jsonb_build_object('id', p.id, 'type', p.type, 'read', p.read, 'created_at', p.created_at,
           'entity_type', p.entity_type, 'entity_id', p.entity_id, 'payload', p.payload,
           'actor', private.pj(p.actor_id)) order by p.created_at desc),
         count(*), min(p.created_at) into items, n, last_at from page p;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('before', last_at) end);
end $function$;

CREATE OR REPLACE FUNCTION public.mark_notifications_read(_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n integer;
begin
  update public.notifications set read = true, read_at = now()
   where user_id = (select auth.uid()) and not read and (_ids is null or id = any(_ids));
  get diagnostics n = row_count;
  return n;
end $function$;

CREATE OR REPLACE FUNCTION public.get_unread_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'notifications', (select count(*) from public.notifications n where n.user_id = (select auth.uid()) and not n.read and n.type not in ('message','message_request')),
    'messages', (select count(*) from public.conversation_members cm
                   join public.messages m on m.conversation_id = cm.conversation_id
                  where cm.user_id = (select auth.uid()) and m.sender_id <> cm.user_id and m.created_at > cm.last_read_at
                    and cm.request_state <> 'declined'),
    'message_requests', (select count(*) from public.conversation_members cm where cm.user_id = (select auth.uid()) and cm.request_state = 'pending'),
    'follow_requests', (select count(*) from public.follow_requests r where r.target_id = (select auth.uid())));
$function$;

CREATE OR REPLACE FUNCTION public.export_my_data()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with me as (select (select auth.uid()) as v)
  select case when (select v from me) is null then null else jsonb_build_object(
    'exported_at', now(),
    'account', (select jsonb_build_object('id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at) from auth.users u, me where u.id = me.v),
    'profile', (select to_jsonb(p) from public.profiles p, me where p.id = me.v),
    'privacy_settings', (select to_jsonb(s) from public.privacy_settings s, me where s.user_id = me.v),
    'notification_preferences', (select to_jsonb(n) from public.notification_preferences n, me where n.user_id = me.v),
    'transmissions', coalesce((select jsonb_agg(to_jsonb(t) - 'search_tsv' order by t.created_at) from public.transmissions t, me where t.author_id = me.v), '[]'),
    'reactions', coalesce((select jsonb_agg(jsonb_build_object('transmission_id', r.transmission_id, 'type', r.type, 'variant', r.variant, 'created_at', r.created_at)) from public.reactions r, me where r.user_id = me.v), '[]'),
    'following', coalesce((select jsonb_agg(jsonb_build_object('id', f.following_id, 'since', f.created_at)) from public.follows f, me where f.follower_id = me.v), '[]'),
    'followers', coalesce((select jsonb_agg(jsonb_build_object('id', f.follower_id, 'since', f.created_at)) from public.follows f, me where f.following_id = me.v), '[]'),
    'follow_requests_sent', coalesce((select jsonb_agg(jsonb_build_object('target', r.target_id, 'at', r.created_at)) from public.follow_requests r, me where r.requester_id = me.v), '[]'),
    'blocks', coalesce((select jsonb_agg(b.blocked_id) from public.blocks b, me where b.blocker_id = me.v), '[]'),
    'mutes', coalesce((select jsonb_agg(jsonb_build_object('type', m.target_type, 'target', m.target)) from public.mutes m, me where m.muter_id = me.v), '[]'),
    'communities', coalesce((select jsonb_agg(jsonb_build_object('community_id', c.community_id, 'role', c.role, 'since', c.created_at)) from public.community_members c, me where c.user_id = me.v), '[]'),
    'reports_filed', coalesce((select jsonb_agg(jsonb_build_object('target_type', r.target_type, 'target_id', r.target_id, 'reason', r.reason, 'status', r.status, 'created_at', r.created_at)) from public.reports r, me where r.reporter_id = me.v), '[]'),
    'appeals', coalesce((select jsonb_agg(to_jsonb(a) - 'decided_by') from public.moderation_appeals a, me where a.user_id = me.v), '[]'),
    'messages_note', 'Direct messages are end-to-end encrypted; the server only holds ciphertext, exported here as stored.',
    'messages', coalesce((select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id, 'created_at', m.created_at, 'ciphertext', m.ciphertext, 'nonce', m.nonce)) from public.messages m, me where m.sender_id = me.v), '[]'),
    'oracle_messages', coalesce((select jsonb_agg(jsonb_build_object('role', o.role, 'content', o.content, 'created_at', o.created_at)) from public.oracle_messages o, me where o.user_id = me.v), '[]'),
    'avatar', (select to_jsonb(a) from public.avatars a, me where a.user_id = me.v limit 1),
    'lesson_progress', coalesce((select jsonb_agg(to_jsonb(l) - 'user_id') from public.lesson_progress l, me where l.user_id = me.v), '[]'),
    'academy_unlocks', coalesce((select jsonb_agg(jsonb_build_object('channel_id', c.channel_id, 'since', c.created_at)) from public.channel_members c, me where c.user_id = me.v), '[]'),
    'game_scores', coalesce((select jsonb_agg(jsonb_build_object('game', g.game, 'score', g.score, 'at', g.created_at)) from public.game_scores g, me where g.user_id = me.v), '[]'),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'acquired_at', i.acquired_at)) from public.user_inventory i, me where i.user_id = me.v), '[]'),
    'missions', coalesce((select jsonb_agg(to_jsonb(um) - 'user_id') from public.user_missions um, me where um.user_id = me.v), '[]'),
    'dating_profile', (select to_jsonb(d) - 'user_id' from public.dating_profiles d, me where d.user_id = me.v),
    'dating_likes_sent', coalesce((select jsonb_agg(jsonb_build_object('likee', d.likee, 'at', d.created_at)) from public.dating_likes d, me where d.liker = me.v), '[]'),
    'membership_waitlist', coalesce((select jsonb_agg(jsonb_build_object('tier', w.tier, 'at', w.created_at)) from public.membership_waitlist w, me where w.user_id = me.v), '[]'),
    'activity_days', coalesce((select jsonb_agg(jsonb_build_object('day', d.day, 'actions', d.actions)) from public.user_activity_days d, me where d.user_id = me.v), '[]')
  ) end;
$function$;

CREATE OR REPLACE FUNCTION public.creator_analytics(_days integer DEFAULT 28)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid := (select auth.uid()); d integer := least(greatest(coalesce(_days, 28), 7), 90); today date := (now() at time zone 'utc')::date; since date;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  since := today - (d - 1);
  return (
    with my as (
      select t.id, t.content, t.created_at, t.reply_count, coalesce(cardinality(t.media_urls), 0) as media
        from public.transmissions t where t.author_id = v and t.parent_id is null and t.deleted_at is null),
    rx as (
      select r.transmission_id, r.type, r.created_at from public.reactions r join my on my.id = r.transmission_id
       where r.user_id <> v and r.type in ('resonate', 'activate', 'transmit', 'codex')),
    vw as (
      select pv.transmission_id, pv.created_at from public.post_views pv join my on my.id = pv.transmission_id
       where pv.viewer_id is distinct from v),
    rp as (
      select c.parent_id, c.created_at from public.transmissions c join my on my.id = c.parent_id
       where c.author_id is distinct from v and c.deleted_at is null),
    fl as (select f.created_at from public.follows f where f.following_id = v),
    days as (select (since + i) as day from generate_series(0, d - 1) i)
    select jsonb_build_object(
      'days', d, 'since', since,
      'totals', jsonb_build_object(
        'posts', (select count(*) from my),
        'views', (select count(*) from vw),
        'replies', (select count(*) from rp),
        'followers', (select count(*) from fl),
        'reactions', (select jsonb_build_object('resonate', count(*) filter (where type = 'resonate'), 'activate', count(*) filter (where type = 'activate'),
                                                'transmit', count(*) filter (where type = 'transmit'), 'codex', count(*) filter (where type = 'codex')) from rx)),
      'window', jsonb_build_object(
        'posts', (select count(*) from my where (created_at at time zone 'utc')::date >= since),
        'views', (select count(*) from vw where (created_at at time zone 'utc')::date >= since),
        'replies', (select count(*) from rp where (created_at at time zone 'utc')::date >= since),
        'new_followers', (select count(*) from fl where (created_at at time zone 'utc')::date >= since),
        'reactions', (select jsonb_build_object('resonate', count(*) filter (where type = 'resonate'), 'activate', count(*) filter (where type = 'activate'),
                                                'transmit', count(*) filter (where type = 'transmit'), 'codex', count(*) filter (where type = 'codex'))
                        from rx where (created_at at time zone 'utc')::date >= since)),
      'series', (select jsonb_agg(jsonb_build_object(
          'day', dd.day,
          'views', (select count(*) from vw where (vw.created_at at time zone 'utc')::date = dd.day),
          'reactions', (select count(*) from rx where (rx.created_at at time zone 'utc')::date = dd.day),
          'new_followers', (select count(*) from fl where (fl.created_at at time zone 'utc')::date = dd.day),
          'followers', (select count(*) from fl where fl.created_at is null or (fl.created_at at time zone 'utc')::date <= dd.day)) order by dd.day) from days dd),
      'top_posts', coalesce((select jsonb_agg(x order by (x->>'views')::int + (x->>'reactions')::int desc, x->>'created_at' desc)
          from (select jsonb_build_object('id', my.id, 'excerpt', left(my.content, 140), 'created_at', my.created_at, 'media', my.media,
                         'views', (select count(*) from vw where vw.transmission_id = my.id),
                         'reactions', (select count(*) from rx where rx.transmission_id = my.id and rx.type <> 'codex'),
                         'saves', (select count(*) from rx where rx.transmission_id = my.id and rx.type = 'codex'),
                         'replies', (select count(*) from rp where rp.parent_id = my.id)) as x
                  from my order by (select count(*) from vw where vw.transmission_id = my.id) + (select count(*) from rx where rx.transmission_id = my.id) desc, my.created_at desc
                  limit 5) t), '[]'::jsonb)
    ));
end $function$;

-- get_follow_list no longer needs it
drop function if exists private.profile_is_restricted(uuid);

grant execute on function public.get_profile(text) to public, anon, authenticated, service_role;
revoke all on function public.creator_analytics(integer) from public, anon;
grant execute on function public.creator_analytics(integer) to authenticated;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
