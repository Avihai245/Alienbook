-- Alienbook — Communities and Academy (migration 20261129000720)
-- Communities
--  * cover_preset: the design's six generated covers (aurora … void); uploaded covers stay in cover_url.
--  * Edits are validated server-side (lengths, accent colour, media must be the owner's own post-media
--    upload) and a private community can never be flipped public (its posts were shared with members only).
--  * Roles change only through community_manage(): the direct UPDATE (role) grant let any moderator
--    appoint other moderators, bypassing "owner only".
--  * community_manage() hardened: approve needs a pending request (mods could force-add anyone),
--    restore only undoes community removals (never platform moderation), pin only visible top-level posts.
--  * Join requests: validated (active, non-public, not already a member, ≤500 chars, rate limited) and
--    the owner is notified.
--  * Read RPCs: list_communities (discover/trending from real joins+posts, search, topics),
--    get_community, community_members_page, community_pinned, community_mod_queue (mods only).
-- Academy
--  * lesson_progress(user_id, channel_id, lesson_key, completed_at): own rows only; a lesson can only be
--    recorded for a course the being has unlocked (channel_members). Completing lessons grants nothing.
--  * get_academy(): channels + real learner counts (channel_members) + the caller's unlocks/progress.
-- Rollback: supabase/rollback/20261129000720_communities_academy.down.sql

-- ───────────────────────────── communities ─────────────────────────────
alter table public.communities add column if not exists cover_preset text;
do $$ begin
  alter table public.communities add constraint communities_cover_preset_check
    check (cover_preset is null or cover_preset in ('aurora','nebula','grid','waves','sunrise','void'));
exception when duplicate_object then null; end $$;
grant insert (cover_preset), update (cover_preset) on public.communities to authenticated;

-- A media URL the caller uploaded themselves to the public post-media bucket (<uid>/<file>).
create or replace function private.own_post_media(_url text) returns boolean
language sql stable set search_path = '' as $$
  select _url ~ ('^https?://[^[:space:]/?#]+/storage/v1/object/public/post-media/'
                 || coalesce((select auth.uid())::text, '-') || '/[A-Za-z0-9._-]+$');
$$;

create or replace function private.communities_validate() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  new.description := nullif(btrim(coalesce(new.description, '')), '');
  new.topic := nullif(btrim(coalesce(new.topic, '')), '');
  if char_length(btrim(coalesce(new.name, ''))) not between 3 and 60 then
    raise exception 'community name must be 3–60 characters' using errcode = '22023';
  end if;
  new.name := btrim(new.name);
  if char_length(coalesce(new.description, '')) > 1000 then raise exception 'description must be 1000 characters or fewer' using errcode = '22023'; end if;
  if char_length(coalesce(new.topic, '')) > 40 then raise exception 'topic must be 40 characters or fewer' using errcode = '22023'; end if;
  if new.accent is not null and new.accent !~ '^#[0-9a-fA-F]{6}$' then raise exception 'accent must be a hex colour like #d3f82b' using errcode = '22023'; end if;
  if new.cover_url is not null and (tg_op = 'INSERT' or new.cover_url is distinct from old.cover_url) and not private.own_post_media(new.cover_url) then
    raise exception 'upload the cover image to Alienbook first' using errcode = '22023';
  end if;
  if new.avatar_url is not null and (tg_op = 'INSERT' or new.avatar_url is distinct from old.avatar_url) and not private.own_post_media(new.avatar_url) then
    raise exception 'upload the community picture to Alienbook first' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    if old.status <> 'active' then raise exception 'this community is % and cannot be edited', old.status using errcode = '42501'; end if;
    if old.visibility = 'private' and new.visibility <> 'private' then
      raise exception 'a private community cannot be made public: its posts were shared with members only' using errcode = '22023';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists communities_validate on public.communities;
create trigger communities_validate before insert or update on public.communities
  for each row execute function private.communities_validate();

-- Roles are changed by community_manage() only (owner appoints/removes moderators).
revoke update (role) on public.community_members from authenticated;

-- ───────────────────────────── join requests ─────────────────────────────
create or replace function private.community_join_requests_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare c record;
begin
  if private.is_trusted() then return new; end if;
  if new.user_id is distinct from (select auth.uid()) then raise exception 'request as yourself' using errcode = '42501'; end if;
  new.created_at := now();
  new.message := nullif(left(btrim(coalesce(new.message, '')), 500), '');
  select visibility, status into c from public.communities where id = new.community_id;
  if not found or c.status <> 'active' then raise exception 'community is not accepting members' using errcode = '42501'; end if;
  if c.visibility = 'public' then raise exception 'this community is open — join it directly' using errcode = '22023'; end if;
  if private.is_community_member(new.community_id, new.user_id) then raise exception 'you are already a member' using errcode = '22023'; end if;
  perform private.rate_limit('join requests',
    (select count(*) from public.community_join_requests r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour'), 20);
  return new;
end $$;
drop trigger if exists community_join_requests_before_insert on public.community_join_requests;
create trigger community_join_requests_before_insert before insert on public.community_join_requests
  for each row execute function private.community_join_requests_before_insert();

create or replace function private.community_join_requests_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select owner_id, name, slug into c from public.communities where id = new.community_id;
  perform private.notify(c.owner_id, new.user_id, 'community', 'community', new.community_id,
    jsonb_build_object('handle', private.handle_of(new.user_id), 'event', 'join_request',
                       'community_id', new.community_id, 'slug', c.slug, 'name', c.name),
    'community_request:' || new.community_id || ':' || new.user_id);
  return null;
end $$;
drop trigger if exists community_join_requests_after_insert on public.community_join_requests;
create trigger community_join_requests_after_insert after insert on public.community_join_requests
  for each row execute function private.community_join_requests_after_insert();

-- ───────────────────────────── rules & flair ─────────────────────────────
do $$ begin
  alter table public.community_rules add constraint community_rules_length_check
    check (char_length(btrim(title)) between 1 and 120 and (body is null or char_length(body) <= 600)) not valid;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.community_flair add constraint community_flair_length_check
    check (char_length(btrim(label)) between 1 and 32 and color ~ '^#[0-9a-fA-F]{6}$') not valid;
exception when duplicate_object then null; end $$;

create or replace function private.community_rules_flair_limit() returns trigger
language plpgsql set search_path = '' as $$
declare n integer;
begin
  if private.is_trusted() then return new; end if;
  if tg_table_name = 'community_rules' then
    select count(*) into n from public.community_rules where community_id = new.community_id;
    if n >= 15 then raise exception 'a community can have up to 15 rules' using errcode = '22023'; end if;
    new.created_at := now();
  else
    select count(*) into n from public.community_flair where community_id = new.community_id;
    if n >= 24 then raise exception 'a community can have up to 24 flair' using errcode = '22023'; end if;
    new.created_at := now();
  end if;
  return new;
end $$;
drop trigger if exists community_rules_limit on public.community_rules;
create trigger community_rules_limit before insert on public.community_rules
  for each row execute function private.community_rules_flair_limit();
drop trigger if exists community_flair_limit on public.community_flair;
create trigger community_flair_limit before insert on public.community_flair
  for each row execute function private.community_rules_flair_limit();

-- ───────────────────────────── moderation ─────────────────────────────
create or replace function public.community_manage(_community uuid, _action text, _user uuid default null, _transmission uuid default null, _reason text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c record; is_owner boolean; target_role text; t record;
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  select id, owner_id, status into c from public.communities where id = _community;
  if c.id is null then raise exception 'community not found' using errcode = 'P0002'; end if;
  if not public.is_community_mod(_community, v) then raise exception 'moderators only' using errcode = '42501'; end if;
  is_owner := c.owner_id = v;
  _reason := nullif(left(btrim(coalesce(_reason, '')), 500), '');

  if _action in ('approve','reject','promote','demote','kick','ban','unban','transfer') then
    if _user is null then raise exception 'choose a being first' using errcode = '22023'; end if;
    if _user = v then raise exception 'you cannot do that to yourself' using errcode = '22023'; end if;
    select role into target_role from public.community_members where community_id = _community and user_id = _user;
  elsif _action in ('remove_post','restore_post','pin_post','unpin_post') then
    select id, parent_id, community_id, moderation_state, moderation_reason, deleted_at into t from public.transmissions where id = _transmission;
    if t.id is null or t.community_id is distinct from _community then raise exception 'post not found in this community' using errcode = 'P0002'; end if;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;

  case _action
    when 'approve' then
      if c.status <> 'active' then raise exception 'community is not accepting members' using errcode = '42501'; end if;
      if not exists (select 1 from public.community_join_requests where community_id = _community and user_id = _user) then
        raise exception 'there is no pending request from this being' using errcode = 'P0002';
      end if;
      if private.is_community_banned(_community, _user) then raise exception 'this being is banned — unban them first' using errcode = '22023'; end if;
      delete from public.community_join_requests where community_id = _community and user_id = _user;
      insert into public.community_members (community_id, user_id, role) values (_community, _user, 'member') on conflict do nothing;
      perform private.notify(_user, v, 'community', 'community', _community,
        jsonb_build_object('handle', private.handle_of(v), 'event', 'join_approved', 'community_id', _community), null);
    when 'reject' then
      delete from public.community_join_requests where community_id = _community and user_id = _user;
    when 'promote' then
      if not is_owner then raise exception 'only the owner can appoint moderators' using errcode = '42501'; end if;
      if target_role is distinct from 'member' then raise exception 'only members can become moderators' using errcode = '22023'; end if;
      update public.community_members set role = 'mod' where community_id = _community and user_id = _user;
    when 'demote' then
      if not is_owner then raise exception 'only the owner can remove moderators' using errcode = '42501'; end if;
      if target_role is distinct from 'mod' then raise exception 'this being is not a moderator' using errcode = '22023'; end if;
      update public.community_members set role = 'member' where community_id = _community and user_id = _user;
    when 'kick' then
      if target_role is null then raise exception 'this being is not a member' using errcode = 'P0002'; end if;
      if target_role = 'owner' then raise exception 'the owner cannot be removed' using errcode = '42501'; end if;
      if target_role = 'mod' and not is_owner then raise exception 'only the owner can remove moderators' using errcode = '42501'; end if;
      delete from public.community_members where community_id = _community and user_id = _user;
    when 'ban' then
      if target_role = 'owner' then raise exception 'the owner cannot be banned' using errcode = '42501'; end if;
      if target_role = 'mod' and not is_owner then raise exception 'only the owner can ban moderators' using errcode = '42501'; end if;
      delete from public.community_members where community_id = _community and user_id = _user;
      delete from public.community_join_requests where community_id = _community and user_id = _user;
      insert into public.community_bans (community_id, user_id, banned_by, reason) values (_community, _user, v, _reason)
      on conflict (community_id, user_id) do update set banned_by = excluded.banned_by, reason = excluded.reason;
    when 'unban' then
      delete from public.community_bans where community_id = _community and user_id = _user;
    when 'remove_post' then
      if t.deleted_at is not null then raise exception 'this post was deleted by its author' using errcode = '22023'; end if;
      if t.moderation_state <> 'visible' then raise exception 'this post is already hidden' using errcode = '22023'; end if;
      update public.transmissions set moderation_state = 'removed', pinned = false, moderated_at = now(), moderated_by = v,
             moderation_reason = 'community: ' || coalesce(_reason, 'removed by a community moderator')
       where id = _transmission;
    when 'restore_post' then
      -- Only undo community removals; platform moderation (staff) is never reversed here.
      if t.moderation_state <> 'removed' or (coalesce(t.moderation_reason, '') not like 'community%'
                                              and coalesce(t.moderation_reason, '') <> 'removed by community moderator') then
        raise exception 'only posts removed by community moderators can be restored here' using errcode = '42501';
      end if;
      update public.transmissions set moderation_state = 'visible', moderated_at = now(), moderated_by = v, moderation_reason = null
       where id = _transmission;
    when 'pin_post', 'unpin_post' then
      if t.parent_id is not null then raise exception 'only posts can be pinned, not replies' using errcode = '22023'; end if;
      if _action = 'pin_post' and (t.moderation_state <> 'visible' or t.deleted_at is not null) then
        raise exception 'only visible posts can be pinned' using errcode = '22023';
      end if;
      update public.transmissions set pinned = (_action = 'pin_post') where id = _transmission;
    when 'transfer' then
      if not is_owner then raise exception 'only the owner can transfer ownership' using errcode = '42501'; end if;
      if target_role is null then raise exception 'the new owner must be a member' using errcode = '22023'; end if;
      if not private.is_active_user(_user) then raise exception 'that account cannot own a community right now' using errcode = '22023'; end if;
      update public.community_members set role = 'mod' where community_id = _community and user_id = v;
      update public.community_members set role = 'owner' where community_id = _community and user_id = _user;
      update public.communities set owner_id = _user where id = _community;
  end case;

  insert into public.moderation_actions (actor_id, target_type, target_id, action, reason, metadata)
  values (v, case when _transmission is not null then 'transmission' else 'profile' end, coalesce(_transmission, _user)::text,
          'community_' || _action, _reason, jsonb_build_object('community_id', _community));
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────────── community reads ─────────────────────────────
-- Discover / Yours. Aggregates (posts and joins in the last 7 days) are computed server-side from real
-- rows; private communities are listed only to their members; suspended/archived ones only under "mine".
create or replace function public.list_communities(_tab text default 'trending', _q text default null, _topic text default null,
                                                   _limit integer default 24, _offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 24), 1), 50);
        q text := nullif(btrim(coalesce(_q, '')), ''); pat text; items jsonb; n integer; topics jsonb;
begin
  pat := case when q is null then null else '%' || replace(replace(replace(left(q, 80), '\', '\\'), '%', '\%'), '_', '\_') || '%' end;
  with base as (
    select c.*, m.role as my_role, m.created_at as my_joined_at,
           (select count(*) from public.transmissions t where t.community_id = c.id and t.parent_id is null and t.deleted_at is null
              and t.moderation_state = 'visible' and t.created_at > now() - interval '7 days') as posts_7d,
           (select count(*) from public.community_members cm where cm.community_id = c.id and cm.created_at > now() - interval '7 days') as joins_7d
      from public.communities c
      left join public.community_members m on m.community_id = c.id and m.user_id = v
     where case when _tab = 'mine' then m.user_id is not null
                else c.status = 'active' and (c.visibility <> 'private' or m.user_id is not null) end
       and (pat is null or c.name ilike pat or coalesce(c.description, '') ilike pat or coalesce(c.topic, '') ilike pat or c.slug ilike pat)
       and (_topic is null or c.topic = _topic)
  ), ranked as (
    select b.*, (b.joins_7d * 2 + b.posts_7d + 2 * log(1 + b.member_count))::double precision as score from base b
  ), page as (
    select r.* from ranked r
     order by case when _tab = 'trending' then r.score end desc nulls last,
              case when _tab = 'mine' then r.my_joined_at end desc nulls last,
              r.created_at desc, r.id
     offset greatest(coalesce(_offset, 0), 0) limit lim
  )
  select jsonb_agg(jsonb_build_object(
           'id', p.id, 'slug', p.slug, 'name', p.name, 'description', p.description, 'topic', p.topic,
           'visibility', p.visibility, 'cover_url', p.cover_url, 'avatar_url', p.avatar_url, 'cover_preset', p.cover_preset,
           'accent', p.accent, 'owner_id', p.owner_id, 'member_count', p.member_count, 'status', p.status, 'created_at', p.created_at,
           'posts_7d', p.posts_7d, 'joins_7d', p.joins_7d,
           'post_count', (select count(*) from public.transmissions t where t.community_id = p.id and t.parent_id is null
                            and t.deleted_at is null and t.moderation_state = 'visible'),
           'faces', coalesce((select jsonb_agg(private.pj(f.user_id)) from (
                      select cm.user_id from public.community_members cm where cm.community_id = p.id
                       order by cm.created_at desc limit 4) f), '[]'::jsonb),
           'viewer', jsonb_build_object('role', p.my_role,
                       'requested', v is not null and exists (select 1 from public.community_join_requests r where r.community_id = p.id and r.user_id = v)))
         order by case when _tab = 'trending' then p.score end desc nulls last,
                  case when _tab = 'mine' then p.my_joined_at end desc nulls last, p.created_at desc, p.id),
         count(*)
    into items, n from page p;
  select coalesce(jsonb_agg(x.topic order by x.cnt desc, x.topic), '[]'::jsonb) into topics from (
    select c.topic, count(*) as cnt from public.communities c
     where c.status = 'active' and c.visibility <> 'private' and c.topic is not null group by c.topic) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb),
                            'next', case when coalesce(n, 0) = lim then greatest(coalesce(_offset, 0), 0) + lim end,
                            'topics', topics);
end $$;

-- One community with the viewer's relationship to it. Metadata is public (as the table is);
-- counts of private content are only returned to beings who can read it.
create or replace function public.get_community(_slug text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.communities; my_role text; readable boolean; is_mod boolean;
begin
  select * into c from public.communities where slug = lower(btrim(_slug)) or id::text = _slug limit 1;
  if c.id is null then return null; end if;
  select role into my_role from public.community_members where community_id = c.id and user_id = v;
  readable := c.status <> 'suspended' and (c.visibility in ('public','restricted') or my_role is not null);
  is_mod := v is not null and public.is_community_mod(c.id, v);
  return jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'name', c.name, 'description', c.description, 'topic', c.topic, 'visibility', c.visibility,
    'cover_url', c.cover_url, 'avatar_url', c.avatar_url, 'cover_preset', c.cover_preset, 'accent', c.accent,
    'owner_id', c.owner_id, 'owner', private.pj(c.owner_id), 'member_count', c.member_count, 'status', c.status, 'created_at', c.created_at,
    'post_count', case when readable then (select count(*) from public.transmissions t where t.community_id = c.id and t.parent_id is null
                                                and t.deleted_at is null and t.moderation_state = 'visible') end,
    'posts_7d', case when readable then (select count(*) from public.transmissions t where t.community_id = c.id and t.parent_id is null
                                              and t.deleted_at is null and t.moderation_state = 'visible' and t.created_at > now() - interval '7 days') end,
    'mod_count', (select count(*) from public.community_members m where m.community_id = c.id and m.role in ('owner','mod')),
    'rules', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'position', r.position, 'title', r.title, 'body', r.body) order by r.position, r.created_at)
                         from public.community_rules r where r.community_id = c.id), '[]'::jsonb),
    'flair', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label, 'color', f.color) order by f.created_at)
                         from public.community_flair f where f.community_id = c.id), '[]'::jsonb),
    'viewer', jsonb_build_object(
      'signed_in', v is not null, 'role', my_role, 'is_mod', is_mod, 'readable', readable,
      'requested', v is not null and exists (select 1 from public.community_join_requests r where r.community_id = c.id and r.user_id = v),
      'banned', v is not null and private.is_community_banned(c.id, v)));
end $$;

create or replace function public.community_members_page(_community uuid, _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 60); items jsonb; n integer; c record;
begin
  select id, visibility, status into c from public.communities where id = _community;
  if c.id is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
  if c.status = 'suspended' or (c.visibility = 'private' and not private.is_community_member(c.id, v)) then
    return jsonb_build_object('items', '[]'::jsonb, 'next', null, 'private', true);
  end if;
  select jsonb_agg(private.pj(x.user_id) || jsonb_build_object('role', x.role, 'joined_at', x.created_at) order by x.rk, x.created_at, x.user_id), count(*)
    into items, n
    from (select m.user_id, m.role, m.created_at, case m.role when 'owner' then 0 when 'mod' then 1 else 2 end as rk
            from public.community_members m
           where m.community_id = _community and not private.is_blocked_pair(v, m.user_id)
           order by rk, m.created_at, m.user_id
           offset greatest(coalesce(_offset, 0), 0) limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when coalesce(n, 0) = lim then greatest(coalesce(_offset, 0), 0) + lim end);
end $$;

-- Pinned community posts. SECURITY INVOKER: every row passes the caller's transmissions RLS.
create or replace function public.community_pinned(_community uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.post_json(x.t, (select auth.uid())) order by (x.t).created_at desc), '[]'::jsonb)
    from (select t from public.transmissions t
           where t.community_id = _community and t.parent_id is null and t.pinned
             and t.deleted_at is null and t.moderation_state = 'visible'
           order by t.created_at desc limit 5) x;
$$;

-- Moderator queue: pending requests, bans and posts removed by community moderators.
create or replace function public.community_mod_queue(_community uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null or not public.is_community_mod(_community, v) then raise exception 'moderators only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'requests', coalesce((select jsonb_agg(jsonb_build_object('user', private.pj(r.user_id), 'message', r.message, 'created_at', r.created_at) order by r.created_at)
                            from public.community_join_requests r where r.community_id = _community), '[]'::jsonb),
    'bans', coalesce((select jsonb_agg(jsonb_build_object('user', private.pj(b.user_id), 'reason', b.reason, 'created_at', b.created_at,
                                                         'banned_by', private.handle_of(b.banned_by)) order by b.created_at desc)
                        from public.community_bans b where b.community_id = _community), '[]'::jsonb),
    'removed', coalesce((select jsonb_agg(private.post_json(x.t, v) || jsonb_build_object('moderated_at', (x.t).moderated_at,
                                            'moderation_reason', (x.t).moderation_reason) order by (x.t).moderated_at desc)
                           from (select t from public.transmissions t
                                  where t.community_id = _community and t.parent_id is null and t.moderation_state = 'removed'
                                    and (t.moderation_reason like 'community%' or t.moderation_reason = 'removed by community moderator')
                                  order by t.moderated_at desc nulls last limit 50) x), '[]'::jsonb));
end $$;

-- ───────────────────────────── academy ─────────────────────────────
create table if not exists public.lesson_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  lesson_key text not null check (lesson_key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  completed_at timestamptz not null default now(),
  primary key (user_id, channel_id, lesson_key)
);
create index if not exists lesson_progress_channel_idx on public.lesson_progress (channel_id);
alter table public.lesson_progress enable row level security;
revoke all on public.lesson_progress from anon, authenticated;
grant select, delete on public.lesson_progress to authenticated;
grant insert (user_id, channel_id, lesson_key) on public.lesson_progress to authenticated;
grant all on public.lesson_progress to service_role;

drop policy if exists "lesson_progress: own rows" on public.lesson_progress;
create policy "lesson_progress: own rows" on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists "lesson_progress: record lessons of unlocked courses" on public.lesson_progress;
create policy "lesson_progress: record lessons of unlocked courses" on public.lesson_progress for insert to authenticated
  with check (user_id = (select auth.uid())
              and exists (select 1 from public.channel_members m where m.channel_id = lesson_progress.channel_id and m.user_id = (select auth.uid())));
drop policy if exists "lesson_progress: own delete" on public.lesson_progress;
create policy "lesson_progress: own delete" on public.lesson_progress for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.lesson_progress_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  new.completed_at := now();
  if (select count(*) from public.lesson_progress p where p.user_id = new.user_id and p.channel_id = new.channel_id) >= 300 then
    raise exception 'too many lessons recorded for this course' using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists lesson_progress_before_insert on public.lesson_progress;
create trigger lesson_progress_before_insert before insert on public.lesson_progress
  for each row execute function private.lesson_progress_before_insert();

-- Catalog: channels with their real learner count (channel_members) and the caller's own state.
create or replace function public.get_academy() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'channels', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'holder_handle', c.holder_handle,
        'holder', (select private.pj(p.id) from public.profiles p where lower(p.handle) = lower(c.holder_handle) limit 1),
        'species', c.species, 'tag', c.tag, 'tag_color', c.tag_color, 'teaser', c.teaser, 'price', c.price,
        'image_url', c.image_url, 'for_humans', c.for_humans, 'created_at', c.created_at,
        'learners', (select count(*) from public.channel_members m where m.channel_id = c.id),
        'unlocked', (select auth.uid()) is not null and exists (select 1 from public.channel_members m where m.channel_id = c.id and m.user_id = (select auth.uid())))
      order by c.created_at, c.id) from public.channels c), '[]'::jsonb),
    'progress', coalesce((select jsonb_agg(jsonb_build_object('channel_id', p.channel_id, 'lesson_key', p.lesson_key, 'completed_at', p.completed_at) order by p.completed_at)
                            from public.lesson_progress p where p.user_id = (select auth.uid())), '[]'::jsonb));
$$;

-- ───────────────────────────── grants ─────────────────────────────
revoke execute on function public.list_communities(text, text, text, integer, integer), public.get_community(text),
  public.community_members_page(uuid, integer, integer), public.community_pinned(uuid), public.community_mod_queue(uuid),
  public.get_academy() from public;
grant execute on function public.list_communities(text, text, text, integer, integer), public.get_community(text),
  public.community_members_page(uuid, integer, integer), public.community_pinned(uuid), public.get_academy() to anon, authenticated;
grant execute on function public.community_mod_queue(uuid) to authenticated;
grant execute on function private.own_post_media(text) to authenticated;
