-- Rollback of 20261201000300_moderation_privacy.sql: puts the values back on the posts, removes the trigger and the
-- private table, and restores the previous admin_content_json. No data is lost in either direction.
drop trigger if exists zz_transmission_moderation_private on public.transmissions;
update public.transmissions t
   set moderated_by = coalesce(t.moderated_by, m.moderated_by),
       moderation_reason = coalesce(t.moderation_reason, m.reason)
  from private.transmission_moderation m
 where m.transmission_id = t.id;
drop function if exists private.transmission_moderation_private();

create or replace function private.admin_content_json(t public.transmissions)
 returns jsonb
 language sql
 stable security definer
 set search_path to ''
as $function$
  select jsonb_build_object(
    'id', t.id, 'author', private.admin_profile_mini(t.author_id), 'author_id', t.author_id,
    'content', t.content, 'media_urls', to_jsonb(coalesce(t.media_urls, '{}'::text[])), 'link_url', t.link_url,
    'post_type', t.post_type, 'parent_id', t.parent_id, 'root_id', t.root_id, 'visibility', t.visibility,
    'frequency_tag', t.frequency_tag,
    'community', (select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'status', c.status)
                    from public.communities c where c.id = t.community_id),
    'created_at', t.created_at, 'inserted_at', t.inserted_at, 'edited_at', t.edited_at, 'edit_count', t.edit_count,
    'deleted_at', t.deleted_at, 'pinned', t.pinned, 'is_burst', t.is_burst, 'expires_at', t.expires_at,
    'moderation_state', t.moderation_state, 'moderated_at', t.moderated_at,
    'moderated_by', private.handle_of(t.moderated_by), 'moderation_reason', t.moderation_reason,
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count,
                                 'codex', t.codex_count, 'replies', t.reply_count, 'dissonance', t.dissonance_count),
    'open_reports', (select count(*) from public.reports r where r.target_type in ('transmission','comment')
                       and r.target_id = t.id::text and r.status in ('open','reviewing')));
$function$;
revoke execute on function private.admin_content_json(public.transmissions) from public, anon;

drop table if exists private.transmission_moderation;
