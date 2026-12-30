-- Rollback of 20261229180000_social_core. Lists keep their rows; threads stay as ordinary replies. Hidden-reply marks and
-- post alerts are dropped with their tables.
create or replace function private.post_json(t public.transmissions, _viewer uuid, _depth integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles; q public.transmissions; c record; mine jsonb; lp public.link_previews; res jsonb;
begin
  if t.id is null then return null; end if;
  select * into a from public.profiles where id = t.author_id;
  select null::uuid as id, null::text as slug, null::text as name, null::text as accent into c;
  if t.community_id is not null then select id, slug, name, accent into c from public.communities where id = t.community_id; end if;
  if _viewer is not null then
    select coalesce(jsonb_object_agg(r.type, coalesce(r.variant, 'on')), '{}'::jsonb) into mine
      from public.reactions r where r.user_id = _viewer and r.transmission_id = t.id;
  end if;
  if t.link_url is not null then
    select * into lp from public.link_previews
     where url_hash = encode(extensions.digest(t.link_url, 'sha256'), 'hex') and status = 'ok';
  end if;
  res := jsonb_build_object(
    'id', t.id, 'author', private.profile_json(a), 'author_id', t.author_id,
    'content', case when t.deleted_at is not null then '' else t.content end,
    'media_urls', case when t.deleted_at is not null then '[]'::jsonb else to_jsonb(coalesce(t.media_urls, '{}')) end,
    'media_alt', case when t.deleted_at is not null then '[]'::jsonb else to_jsonb(coalesce(t.media_alt, '{}')) end,
    'frequency_tag', t.frequency_tag, 'parent_id', t.parent_id, 'root_id', t.root_id, 'visibility', t.visibility,
    'post_type', t.post_type, 'link_url', case when t.deleted_at is not null then null else t.link_url end,
    'link_preview', case when lp.title is not null or lp.image_url is not null then jsonb_build_object('title', lp.title, 'description', lp.description, 'image_url', lp.image_url, 'site_name', lp.site_name) end,
    'is_burst', t.is_burst, 'expires_at', t.expires_at, 'pinned', t.pinned,
    'created_at', t.created_at, 'edited_at', t.edited_at, 'deleted', t.deleted_at is not null,
    'moderation_state', t.moderation_state,
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count,
                                 'codex', t.codex_count, 'replies', t.reply_count, 'views', coalesce((select s.views from public.transmission_stats s where s.transmission_id = t.id), 0),
                                 'dissonance', case when t.author_id = _viewer then t.dissonance_count end),
    'community', case when c.id is not null then jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'accent', c.accent) end,
    'viewer', coalesce(mine, '{}'::jsonb),
    'poll', private.poll_json(t.id, _viewer));
  if t.is_burst and t.parent_id is null then
    -- seen: this viewer's ring state (the author has always seen their own). views: only the author learns the number.
    res := res || jsonb_build_object('story', jsonb_build_object(
      'seen', _viewer is not null and (t.author_id = _viewer
              or exists (select 1 from public.story_views sv where sv.transmission_id = t.id and sv.viewer_id = _viewer)),
      'views', case when _viewer is not null and t.author_id = _viewer then private.story_view_count(t.id, _viewer) end));
  end if;
  if t.quote_of is not null and _depth = 0 then
    if private.can_view_transmission(t.quote_of, _viewer) then select * into q from public.transmissions where id = t.quote_of; end if;
    res := res || jsonb_build_object('quote', case when q.id is null then jsonb_build_object('unavailable', true) else private.post_json(q, _viewer, 1) end);
  end if;
  return res;
end $$;
drop trigger if exists transmissions_social_guard on public.transmissions;
drop trigger if exists transmissions_post_alerts on public.transmissions;
drop trigger if exists follows_end_alerts on public.follows;
drop trigger if exists blocks_leave_lists on public.blocks;
drop function if exists public.publish_posts(jsonb,jsonb), public.set_reply_scope(uuid,text), public.hide_reply(uuid,boolean), public.my_lists(uuid),
  public.save_list(uuid,text,text,boolean), public.delete_list(uuid), public.set_list_member(uuid,uuid,boolean), public.get_list(uuid),
  public.get_list_feed(uuid,timestamptz,uuid,integer), public.set_post_alerts(uuid,boolean), public.followers_you_know(text),
  public.get_post_replies(uuid,text,integer,integer,boolean), public.get_post_context(uuid), public.get_quotes(uuid,integer,integer),
  public.get_post_revisions(uuid), public.get_community_feed(uuid,text,text,uuid,integer,integer),
  public.search_posts(text,text,date,date,text,integer,text,integer,integer);
drop function if exists private.transmissions_social_guard(), private.post_alerts_send(), private.follow_ended(), private.block_leaves_lists(),
  private.finish_publish(uuid[],text,uuid), private.viewer_can_reply(uuid), private.require_reply_allowed(uuid,uuid), private.reply_allowed(uuid,uuid);
drop table if exists public.hidden_replies, public.post_alerts, private.social_core_since;
delete from public.notifications where type = 'new_post';
alter table public.lists drop column if exists pinned;
alter table public.transmissions drop column if exists reply_scope, drop column if exists thread_id, drop column if exists thread_pos;
drop policy if exists "lists: owner reads" on public.lists;
drop policy if exists "list_members: owner reads" on public.list_members;
create policy "Lists visibility" on public.lists for select to public using (is_private = false or (select auth.uid()) = owner_id);
create policy "Beings manage own lists" on public.lists for all to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "List members visible with list" on public.list_members for select to public using (exists (select 1 from public.lists l where l.id = list_id and (not l.is_private or l.owner_id = (select auth.uid()))));
create policy "Owners manage list members" on public.list_members for all to authenticated using (exists (select 1 from public.lists l where l.id = list_id and l.owner_id = (select auth.uid()))) with check (exists (select 1 from public.lists l where l.id = list_id and l.owner_id = (select auth.uid())));
grant select on public.lists, public.list_members to anon;
grant select, insert, update, delete on public.lists, public.list_members to authenticated;
