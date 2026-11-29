-- RLS-SWEEP-3 (Low): who moderated a post was readable by everyone.
-- `transmissions.moderated_by` (a staff member's or community moderator's user id) and, after a restore, the staff
-- `moderation_reason` stayed on the row, which every viewer who can see the post (anon included) can select.
-- A column grant is not possible: invoker RPCs such as get_feed read whole rows. So the values move to a private
-- table and the public columns are kept empty:
--   * moderated_by is never stored on the post any more (always null);
--   * moderation_reason stays on hidden/removed posts (the author needs it to appeal; community moderators see it in
--     their tools) and moves to the private table once the post is visible again.
-- The staff console reads both from the private table. History stays complete in public.moderation_actions and the
-- admin audit log. No row is deleted; the backfill only moves values. Idempotent.
-- Rollback: supabase/rollback/20261201000300_moderation_privacy.down.sql

create table if not exists private.transmission_moderation (
  transmission_id uuid primary key references public.transmissions (id) on delete cascade deferrable initially deferred,
  moderated_by uuid references auth.users (id) on delete set null,
  reason text,
  updated_at timestamptz not null default now()
);
revoke all on private.transmission_moderation from public, anon, authenticated;
create index if not exists idx_transmission_moderation_by on private.transmission_moderation (moderated_by) where moderated_by is not null;

-- Runs after the other BEFORE triggers (names sort after "transmissions_*").
create or replace function private.transmission_moderation_private() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.moderated_at is null and old.moderated_at is not null then
    delete from private.transmission_moderation where transmission_id = new.id;            -- moderation was reset
  end if;
  if new.moderated_by is not null or (new.moderation_state = 'visible' and new.moderation_reason is not null) then
    insert into private.transmission_moderation as m (transmission_id, moderated_by, reason, updated_at)
    values (new.id, new.moderated_by, new.moderation_reason, now())
    on conflict (transmission_id) do update
      set moderated_by = coalesce(excluded.moderated_by, m.moderated_by), reason = excluded.reason, updated_at = now();
    new.moderated_by := null;
    if new.moderation_state = 'visible' then new.moderation_reason := null; end if;
  end if;
  return new;
end $$;
revoke execute on function private.transmission_moderation_private() from public, anon, authenticated;

drop trigger if exists zz_transmission_moderation_private on public.transmissions;
create trigger zz_transmission_moderation_private
  before insert or update of moderated_by, moderation_reason, moderation_state, moderated_at on public.transmissions
  for each row execute function private.transmission_moderation_private();

-- backfill (values move; nothing is lost)
insert into private.transmission_moderation (transmission_id, moderated_by, reason, updated_at)
select t.id, t.moderated_by, case when t.moderation_state = 'visible' then t.moderation_reason end, coalesce(t.moderated_at, now())
  from public.transmissions t
 where t.moderated_by is not null or (t.moderation_state = 'visible' and t.moderation_reason is not null)
on conflict (transmission_id) do nothing;
update public.transmissions
   set moderated_by = null,
       moderation_reason = case when moderation_state = 'visible' then null else moderation_reason end
 where moderated_by is not null or (moderation_state = 'visible' and moderation_reason is not null);

-- The staff console reads who moderated (and the reason of a restore) from the private table.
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
    'moderated_by', private.handle_of((select m.moderated_by from private.transmission_moderation m where m.transmission_id = t.id)),
    'moderation_reason', coalesce(t.moderation_reason, (select m.reason from private.transmission_moderation m where m.transmission_id = t.id)),
    'counts', jsonb_build_object('resonate', t.resonate_count, 'activate', t.activate_count, 'transmit', t.transmit_count,
                                 'codex', t.codex_count, 'replies', t.reply_count, 'dissonance', t.dissonance_count),
    'open_reports', (select count(*) from public.reports r where r.target_type in ('transmission','comment')
                       and r.target_id = t.id::text and r.status in ('open','reviewing')));
$function$;
revoke execute on function private.admin_content_json(public.transmissions) from public, anon;
