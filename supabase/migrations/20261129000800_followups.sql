-- Alienbook production readiness — follow-ups found during integration and review.
-- Rollback: supabase/rollback/20261129000800_followups.down.sql

-- Academy catalog (channels) is curated content: only staff may create/edit/delete entries.
-- Previously any signed-in being could insert/update their own rows, including price and holder.
drop policy if exists "Users create own channels" on public.channels;
drop policy if exists "Users manage own channels" on public.channels;
drop policy if exists "Users delete own channels" on public.channels;
drop policy if exists "channels: staff manage" on public.channels;
create policy "channels: staff manage" on public.channels for all to authenticated
  using (private.is_staff(array['super_admin','admin'])) with check (private.is_staff(array['super_admin','admin']));

-- Personal data export covers every table that holds a being's data (GDPR-style access request),
-- including tables added by the feature migrations 0007xx.
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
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
$$;
revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
