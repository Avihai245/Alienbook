-- Social core: what people expect from X and Reddit, on top of the existing graph.
--   1. threads (several posts published together), per-post reply control, community flair on posts
--   2. sorted replies (top / new / old), hidden replies, quotes, public edit history
--   3. community sorting (hot / new / top) and flair filter
--   4. private lists with their own timeline
--   5. new-post alerts (the bell on a profile), followers you know
--   6. search with operators (from:, since:, until:, has:, min_likes:)
-- Additive. Rollback: supabase/rollback/20261229180000_social_core.down.sql

-- ── 1. columns ──────────────────────────────────────────────────────────
alter table public.transmissions add column if not exists reply_scope text not null default 'everyone';
alter table public.transmissions add column if not exists thread_id uuid references public.transmissions(id) on delete set null;
alter table public.transmissions add column if not exists thread_pos smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'transmissions_reply_scope_check') then
    alter table public.transmissions add constraint transmissions_reply_scope_check check (reply_scope in ('everyone', 'following', 'mentioned', 'nobody'));
  end if;
end $$;
create index if not exists idx_transmissions_thread on public.transmissions (thread_id, thread_pos) where thread_id is not null;
-- Readable like every other column of a visible post (whole-row reads need it). Never writable from the browser.
grant select (reply_scope, thread_id, thread_pos) on public.transmissions to anon, authenticated;

create or replace function private.post_json(t public.transmissions, _viewer uuid, _depth integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.profiles; q public.transmissions; c record; mine jsonb; fl jsonb; lp public.link_previews; res jsonb;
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
    'poll', private.poll_json(t.id, _viewer),
    'reply_scope', t.reply_scope);
  if t.flair_id is not null then
    select jsonb_build_object('id', f.id, 'label', f.label, 'color', f.color) into fl
      from public.community_flair f where f.id = t.flair_id and f.community_id = t.community_id;
    if fl is not null then res := res || jsonb_build_object('flair', fl); end if;
  end if;
  if t.thread_id is not null then
    res := res || jsonb_build_object('thread', jsonb_build_object('id', t.thread_id, 'pos', t.thread_pos,
      'count', (select count(*) from public.transmissions x where x.thread_id = t.thread_id and x.deleted_at is null and x.moderation_state = 'visible')));
  end if;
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

-- May this person reply in the thread started by _root? The author always can. Per-post control narrows the account setting.
create or replace function private.reply_allowed(_root uuid, _who uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare r public.transmissions; acc text;
begin
  select * into r from public.transmissions where id = _root;
  if r.id is null then return false; end if;
  if r.author_id = _who then return true; end if;
  if r.reply_scope = 'nobody' then return false; end if;
  if r.reply_scope in ('following', 'mentioned') then
    if not exists (select 1 from private.extract_mentions(r.content) h join public.profiles p on lower(p.handle) = h where p.id = _who)
       and not (r.reply_scope = 'following' and private.follows(r.author_id, _who)) then return false; end if;
  end if;
  acc := private.who_can(r.author_id, 'reply');
  return acc is null or not (acc = 'nobody' or (acc in ('following', 'followed') and not private.follows(r.author_id, _who)));
end $$;
revoke all on function private.reply_allowed(uuid, uuid) from public, anon, authenticated;

-- Raises when the reply is not allowed. Callable by the trigger's caller; it reveals only what the reply button already shows.
create or replace function private.require_reply_allowed(_parent uuid, _who uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare rid uuid; scope text;
begin
  select coalesce(p.root_id, p.id) into rid from public.transmissions p where p.id = _parent;
  select t.reply_scope into scope from public.transmissions t where t.id = rid;
  if coalesce(scope, 'everyone') <> 'everyone' and not private.reply_allowed(rid, _who) then
    raise exception '%', case scope when 'nobody' then 'replies are turned off for this post'
                                    when 'following' then 'only people the author follows or mentions can reply'
                                    else 'only people mentioned in this post can reply' end using errcode = '42501';
  end if;
end $$;
revoke all on function private.require_reply_allowed(uuid, uuid) from public, anon;
grant execute on function private.require_reply_allowed(uuid, uuid) to authenticated;

-- Runs as the caller: private.is_trusted() must see who is really writing.
create or replace function private.transmissions_social_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.flair_id is not null and not exists (select 1 from public.community_flair f where f.id = new.flair_id and f.community_id = new.community_id) then
    new.flair_id := null;                 -- a flair only makes sense in its own community
  end if;
  if tg_op = 'INSERT' and new.parent_id is not null then
    new.reply_scope := 'everyone';
    if not private.is_trusted() then perform private.require_reply_allowed(new.parent_id, new.author_id); end if;
  end if;
  return new;
end $$;
revoke all on function private.transmissions_social_guard() from public, anon, authenticated;
drop trigger if exists transmissions_social_guard on public.transmissions;
create trigger transmissions_social_guard before insert or update of flair_id, community_id on public.transmissions
  for each row execute function private.transmissions_social_guard();

-- Marks a chain the caller has just published. Checks that it really is their own chain.
create or replace function private.finish_publish(_ids uuid[], _scope text, _flair uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); n integer := cardinality(_ids);
begin
  if v is null or n is null or n < 1 then raise exception 'nothing to publish' using errcode = '22023'; end if;
  if (select count(*) from unnest(_ids) with ordinality as x(id, i)
        join public.transmissions t on t.id = x.id and t.author_id = v
         and (case when x.i = 1 then t.parent_id is null else t.parent_id = _ids[x.i - 1] end)) <> n then
    raise exception 'these posts do not form one thread' using errcode = '22023';
  end if;
  update public.transmissions set reply_scope = coalesce(_scope, 'everyone'), flair_id = coalesce(_flair, flair_id) where id = _ids[1];
  if n > 1 then
    update public.transmissions t set thread_id = _ids[1], thread_pos = x.i
      from unnest(_ids) with ordinality as x(id, i) where t.id = x.id;
  end if;
end $$;
revoke all on function private.finish_publish(uuid[], text, uuid) from public, anon;
grant execute on function private.finish_publish(uuid[], text, uuid) to authenticated;

-- Publishes one post or a thread of up to 25, all or nothing. Every post goes through create_transmission, so the same
-- limits, media rules and community rules apply. _posts: [{id, content, media_urls, media_alt, link_url}]; _opts belongs to
-- the first post: {frequency_tag, visibility, community_id, quote_of, is_burst, poll_options, poll_closes_at, reply_scope, flair_id}
create or replace function public.publish_posts(_posts jsonb, _opts jsonb default '{}'::jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare n integer; i integer; p jsonb; r jsonb; ids uuid[] := '{}'; scope text := coalesce(_opts ->> 'reply_scope', 'everyone');
        arr text[]; alts text[]; polls text[];
begin
  if (select auth.uid()) is null then raise exception 'sign in to post' using errcode = '28000'; end if;
  if jsonb_typeof(_posts) is distinct from 'array' then raise exception 'nothing to publish' using errcode = '22023'; end if;
  n := jsonb_array_length(_posts);
  if n not between 1 and 25 then raise exception 'a thread can have up to 25 posts' using errcode = '22023'; end if;
  if scope not in ('everyone', 'following', 'mentioned', 'nobody') then raise exception 'unknown reply setting' using errcode = '22023'; end if;
  if n > 1 and coalesce((_opts ->> 'is_burst')::boolean, false) then raise exception 'a burst cannot be a thread' using errcode = '22023'; end if;
  if jsonb_typeof(_opts -> 'poll_options') = 'array' then polls := array(select jsonb_array_elements_text(_opts -> 'poll_options')); end if;
  for i in 1..n loop
    p := _posts -> (i - 1);
    arr := case when jsonb_typeof(p -> 'media_urls') = 'array' then array(select jsonb_array_elements_text(p -> 'media_urls')) else '{}' end;
    alts := case when jsonb_typeof(p -> 'media_alt') = 'array' then array(select jsonb_array_elements_text(p -> 'media_alt')) else '{}' end;
    if i = 1 then
      r := public.create_transmission((p ->> 'id')::uuid, p ->> 'content', arr, alts,
             coalesce(_opts ->> 'frequency_tag', 'StarMessage')::public.frequency_tag_type, coalesce(_opts ->> 'visibility', 'public'), null,
             (_opts ->> 'quote_of')::uuid, (_opts ->> 'community_id')::uuid, p ->> 'link_url', coalesce((_opts ->> 'is_burst')::boolean, false), null,
             polls, (_opts ->> 'poll_closes_at')::timestamptz);
    else
      r := public.create_transmission((p ->> 'id')::uuid, p ->> 'content', arr, alts, _parent_id => ids[i - 1], _link_url => p ->> 'link_url');
    end if;
    ids := ids || (r ->> 'id')::uuid;
  end loop;
  perform private.finish_publish(ids, scope, (_opts ->> 'flair_id')::uuid);
  return jsonb_build_object('id', ids[1], 'ids', to_jsonb(ids));
end $$;

create or replace function public.set_reply_scope(_id uuid, _scope text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if _scope is null or _scope not in ('everyone', 'following', 'mentioned', 'nobody') then raise exception 'unknown reply setting' using errcode = '22023'; end if;
  update public.transmissions set reply_scope = _scope
   where id = _id and author_id = (select auth.uid()) and parent_id is null and deleted_at is null;
  if not found then raise exception 'only the author can change who can reply' using errcode = '42501'; end if;
  return jsonb_build_object('reply_scope', _scope);
end $$;

-- ── 2. replies, quotes, history ─────────────────────────────────────────
create table if not exists public.hidden_replies (
  transmission_id uuid primary key references public.transmissions(id) on delete cascade,
  hidden_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists idx_hidden_replies_by on public.hidden_replies (hidden_by);
alter table public.hidden_replies enable row level security;
revoke all on public.hidden_replies from public, anon, authenticated;
grant select (transmission_id) on public.hidden_replies to anon, authenticated;
drop policy if exists "hidden_replies: with the reply" on public.hidden_replies;
create policy "hidden_replies: with the reply" on public.hidden_replies for select to anon, authenticated
  using (exists (select 1 from public.transmissions t where t.id = transmission_id));

create or replace function public.hide_reply(_id uuid, _hidden boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.transmissions;
begin
  select * into t from public.transmissions where id = _id;
  if v is null or t.id is null or t.parent_id is null or t.root_author_id is distinct from v or t.author_id = v then
    raise exception 'only the author of the conversation can hide replies' using errcode = '42501';
  end if;
  if coalesce(_hidden, true) then insert into public.hidden_replies (transmission_id, hidden_by) values (_id, v) on conflict do nothing;
  else delete from public.hidden_replies where transmission_id = _id; end if;
  return jsonb_build_object('hidden', coalesce(_hidden, true));
end $$;

-- Direct replies in a chosen order. The author's own thread continuation is left out (get_post_context returns it).
create or replace function public.get_post_replies(_parent uuid, _sort text default 'top', _offset integer default 0, _limit integer default 30, _hidden boolean default false)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 5000);
        reps jsonb; n integer; tid uuid;
begin
  select p.thread_id into tid from public.transmissions p where p.id = _parent;
  select jsonb_agg(private.post_json(x.r, v) order by x.rn), count(*) into reps, n from (
    select r, row_number() over (order by
             case when _sort = 'top' then private.t_engagement(r.resonate_count, r.activate_count, r.transmit_count, r.codex_count, r.reply_count, r.dissonance_count) end desc nulls last,
             case when _sort = 'new' then r.created_at end desc nulls last, r.created_at, r.id) as rn
      from public.transmissions r
     where r.parent_id = _parent and (tid is null or r.thread_id is distinct from tid)
       and exists (select 1 from public.hidden_replies h where h.transmission_id = r.id) = coalesce(_hidden, false)
     order by rn offset off limit lim) x;
  return jsonb_build_object('items', coalesce(reps, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

-- What the post page shows around a post: quote count, whether the viewer may reply, hidden replies, the rest of a thread.
create or replace function public.get_post_context(_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); t public.transmissions; chain jsonb;
begin
  select * into t from public.transmissions where id = _id;
  if t.id is null then return null; end if;
  if t.thread_id is not null then
    select jsonb_agg(private.post_json(x.r, v) order by (x.r).thread_pos) into chain from (
      select r from public.transmissions r where r.thread_id = t.thread_id and r.thread_pos > t.thread_pos and r.deleted_at is null order by r.thread_pos limit 25) x;
  end if;
  return jsonb_build_object(
    'quotes', (select count(*) from public.transmissions q where q.quote_of = _id and q.deleted_at is null),
    'hidden_replies', (select count(*) from public.transmissions r join public.hidden_replies h on h.transmission_id = r.id where r.parent_id = _id),
    'can_reply', private.viewer_can_reply(_id),
    'root_author_id', t.root_author_id,
    'thread', coalesce(chain, '[]'::jsonb));
end $$;
-- Answers only for the signed-in viewer and only for a post they can see.
create or replace function private.viewer_can_reply(_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is null
      or (private.can_view_transmission(_id, (select auth.uid()))
          and private.reply_allowed((select coalesce(t.root_id, t.id) from public.transmissions t where t.id = _id), (select auth.uid())));
$$;
revoke all on function private.viewer_can_reply(uuid) from public;
grant execute on function private.viewer_can_reply(uuid) to anon, authenticated;

create or replace function public.get_quotes(_id uuid, _offset integer default 0, _limit integer default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 5000); items jsonb; n integer;
begin
  select jsonb_agg(private.post_json(x.t, v) order by (x.t).created_at desc, (x.t).id desc), count(*) into items, n from (
    select t from public.transmissions t where t.quote_of = _id and t.deleted_at is null and not private.hidden_for_viewer(t, v)
     order by t.created_at desc, t.id desc offset off limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

-- Earlier versions of an edited post, for anyone who can see the post. Edits made before this feature were described to
-- their authors as kept for moderation only, so they stay private.
create or replace function public.get_post_revisions(_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.can_view_transmission(_id, (select auth.uid())) or exists (select 1 from public.transmissions t where t.id = _id and t.deleted_at is not null) then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('content', r.content, 'replaced_at', r.created_at) order by r.created_at desc)
                     from public.transmission_revisions r
                    where r.transmission_id = _id and r.created_at >= (select s.value from private.social_core_since s)), '[]'::jsonb);
end $$;
create table if not exists private.social_core_since (value timestamptz not null);
insert into private.social_core_since select now() where not exists (select 1 from private.social_core_since);

-- ── 3. communities: sorting and flair filter ────────────────────────────
create or replace function public.get_community_feed(_community uuid, _sort text default 'hot', _window text default 'week', _flair uuid default null, _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 2000);
        since timestamptz := case when _sort = 'top' then case _window when 'day' then now() - interval '1 day' when 'week' then now() - interval '7 days'
                                                                     when 'month' then now() - interval '30 days' when 'year' then now() - interval '365 days' end end;
        items jsonb; n integer;
begin
  select jsonb_agg(private.post_json(x.t, v) order by x.rn), count(*) into items, n from (
    select t, row_number() over (order by
             case when _sort = 'hot' then private.t_hot_key(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count, t.created_at)
                  when _sort = 'top' then private.t_engagement(t.resonate_count, t.activate_count, t.transmit_count, t.codex_count, t.reply_count, t.dissonance_count) end desc nulls last,
             t.created_at desc, t.id desc) as rn
      from public.transmissions t
     where t.community_id = _community and t.parent_id is null and t.deleted_at is null
       and (since is null or t.created_at > since) and (_flair is null or t.flair_id = _flair)
       and not private.hidden_for_viewer(t, v)
     order by rn offset off limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim then jsonb_build_object('offset', off + lim) end);
end $$;

-- ── 4. lists (private to their owner) ───────────────────────────────────
alter table public.lists add column if not exists pinned boolean not null default false;
-- Written only through the functions below, which apply the limits and the block rules.
revoke all on public.lists, public.list_members from public, anon, authenticated;
grant select on public.lists, public.list_members to authenticated;
drop policy if exists "Lists visibility" on public.lists;
drop policy if exists "Beings manage own lists" on public.lists;
drop policy if exists "List members visible with list" on public.list_members;
drop policy if exists "Owners manage list members" on public.list_members;
drop policy if exists "lists: owner reads" on public.lists;
create policy "lists: owner reads" on public.lists for select to authenticated using (owner_id = (select auth.uid()));
drop policy if exists "list_members: owner reads" on public.list_members;
create policy "list_members: owner reads" on public.list_members for select to authenticated
  using (exists (select 1 from public.lists l where l.id = list_id and l.owner_id = (select auth.uid())));

create or replace function public.my_lists(_member uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'description', l.description, 'pinned', l.pinned,
           'member_count', (select count(*) from public.list_members m where m.list_id = l.id),
           'has_member', _member is not null and exists (select 1 from public.list_members m where m.list_id = l.id and m.member_id = _member))
           order by l.pinned desc, l.created_at desc), '[]'::jsonb)
    from public.lists l where l.owner_id = (select auth.uid());
$$;

create or replace function public.save_list(_id uuid, _name text, _description text default null, _pinned boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); nm text := btrim(coalesce(_name, '')); ds text := nullif(btrim(coalesce(_description, '')), ''); lid uuid := _id;
begin
  if v is null then raise exception 'sign in to use lists' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to do this right now' using errcode = '42501'; end if;
  if char_length(nm) not between 1 and 50 then raise exception 'a list name has 1 to 50 characters' using errcode = '22023'; end if;
  if char_length(ds) > 200 then raise exception 'a list description can be up to 200 characters' using errcode = '22001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lists:' || v, 0));
  if coalesce(_pinned, false) and (select count(*) from public.lists l where l.owner_id = v and l.pinned and l.id is distinct from _id) >= 5 then
    raise exception 'you can pin up to 5 lists' using errcode = '22023';
  end if;
  if _id is null then
    if (select count(*) from public.lists l where l.owner_id = v) >= 50 then raise exception 'you can have up to 50 lists' using errcode = '22023'; end if;
    insert into public.lists (owner_id, name, description, is_private, pinned) values (v, nm, ds, true, coalesce(_pinned, false)) returning id into lid;
  else
    update public.lists set name = nm, description = ds, pinned = coalesce(_pinned, false) where id = _id and owner_id = v;
    if not found then raise exception 'list not found' using errcode = 'P0002'; end if;
  end if;
  return jsonb_build_object('id', lid);
end $$;

create or replace function public.delete_list(_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lists where id = _id and owner_id = (select auth.uid());
  if not found then raise exception 'list not found' using errcode = 'P0002'; end if;
end $$;

create or replace function public.set_list_member(_list uuid, _member uuid, _on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  perform 1 from public.lists where id = _list and owner_id = v for update;
  if not found then raise exception 'list not found' using errcode = 'P0002'; end if;
  if not coalesce(_on, false) then delete from public.list_members where list_id = _list and member_id = _member;
  else
    if not exists (select 1 from public.profiles where id = _member) then raise exception 'account not found' using errcode = 'P0002'; end if;
    if private.is_blocked_pair(v, _member) then raise exception 'you cannot add this account' using errcode = '42501'; end if;
    if (select count(*) from public.list_members where list_id = _list) >= 500 then raise exception 'a list can have up to 500 people' using errcode = '22023'; end if;
    insert into public.list_members (list_id, member_id) values (_list, _member) on conflict do nothing;
  end if;
  return jsonb_build_object('has_member', coalesce(_on, false));
end $$;

create or replace function public.get_list(_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'name', l.name, 'description', l.description, 'pinned', l.pinned,
           'members', coalesce((select jsonb_agg(private.pj(m.member_id) order by m.created_at desc) from public.list_members m where m.list_id = l.id), '[]'::jsonb))
    from public.lists l where l.id = _id;
$$;

create or replace function public.get_list_feed(_id uuid, _before timestamptz default null, _before_id uuid default null, _limit integer default 30) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); items jsonb; n integer;
        bid uuid := coalesce(_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid);
begin
  -- newest `lim` posts of each member, then the newest `lim` overall (bounded, index per author)
  select jsonb_agg(private.post_json(x.t, v) order by (x.t).created_at desc, (x.t).id desc), count(*) into items, n from (
    select c.t from public.list_members m
      cross join lateral (select t from public.transmissions t
                           where t.author_id = m.member_id and t.parent_id is null and t.deleted_at is null
                             and (_before is null or (t.created_at, t.id) < (_before, bid))
                             and not private.hidden_for_viewer(t, v)
                           order by t.created_at desc, t.id desc limit lim) c
     where m.list_id = _id
     order by (c.t).created_at desc, (c.t).id desc limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb),
    'next', case when n = lim then jsonb_build_object('before', (items -> (lim - 1)) ->> 'created_at', 'before_id', (items -> (lim - 1)) ->> 'id') end);
end $$;

-- ── 5. new-post alerts and followers you know ───────────────────────────
create table if not exists public.post_alerts (
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (subscriber_id, author_id),
  check (subscriber_id <> author_id)
);
create index if not exists idx_post_alerts_author on public.post_alerts (author_id);
alter table public.post_alerts enable row level security;
revoke all on public.post_alerts from public, anon, authenticated;
grant select on public.post_alerts to authenticated;
drop policy if exists "post_alerts: own" on public.post_alerts;
create policy "post_alerts: own" on public.post_alerts for select to authenticated using (subscriber_id = (select auth.uid()));

create or replace function public.set_post_alerts(_author uuid, _on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in to get alerts' using errcode = '28000'; end if;
  if not coalesce(_on, false) then delete from public.post_alerts where subscriber_id = v and author_id = _author;
  else
    if not private.follows(v, _author) then raise exception 'follow this account to get alerts about its posts' using errcode = '42501'; end if;
    if (select count(*) from public.post_alerts where subscriber_id = v) >= 200 then raise exception 'you can get alerts from up to 200 accounts' using errcode = '22023'; end if;
    insert into public.post_alerts (subscriber_id, author_id) values (v, _author) on conflict do nothing;
  end if;
  return jsonb_build_object('on', coalesce(_on, false));
end $$;

-- Alerts end with the follow (a block removes the follow too), and a blocked person leaves the blocker's and their own lists.
create or replace function private.follow_ended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.post_alerts where subscriber_id = old.follower_id and author_id = old.following_id;
  return null;
end $$;
revoke all on function private.follow_ended() from public, anon, authenticated;
drop trigger if exists follows_end_alerts on public.follows;
create trigger follows_end_alerts after delete on public.follows for each row execute function private.follow_ended();

create or replace function private.block_leaves_lists() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.list_members m using public.lists l
   where l.id = m.list_id and ((l.owner_id = new.blocker_id and m.member_id = new.blocked_id) or (l.owner_id = new.blocked_id and m.member_id = new.blocker_id));
  return null;
end $$;
revoke all on function private.block_leaves_lists() from public, anon, authenticated;
drop trigger if exists blocks_leave_lists on public.blocks;
create trigger blocks_leave_lists after insert on public.blocks for each row execute function private.block_leaves_lists();

create or replace function private.post_alerts_send() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null or new.moderation_state <> 'visible' or new.created_at < now() - interval '1 hour' then return null; end if;
  perform private.notify(a.subscriber_id, new.author_id, 'new_post', 'transmission', new.id,
            jsonb_build_object('handle', private.handle_of(new.author_id), 'transmission_id', new.id, 'excerpt', left(new.content, 140)), 'new_post:' || new.id)
     from public.post_alerts a
    where a.author_id = new.author_id and private.can_view_transmission(new.id, a.subscriber_id)
      and not exists (select 1 from private.extract_mentions(new.content) h join public.profiles p on lower(p.handle) = h where p.id = a.subscriber_id);
  return null;
end $$;
revoke all on function private.post_alerts_send() from public, anon, authenticated;
drop trigger if exists transmissions_post_alerts on public.transmissions;
create trigger transmissions_post_alerts after insert on public.transmissions for each row execute function private.post_alerts_send();

create or replace function public.followers_you_know(_handle text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); p public.profiles;
begin
  select * into p from public.profiles where lower(handle) = lower(btrim(_handle, '@ '));
  if v is null or p.id is null or p.id = v or private.is_blocked_pair(v, p.id)
     or private.effective_status(p.account_status, p.suspended_until) <> 'active' or (p.is_protected and not private.follows(v, p.id)) then
    return jsonb_build_object('count', 0, 'items', '[]'::jsonb);
  end if;
  return (with k as (
      select f.follower_id as id, f.created_at from public.follows f
        join public.follows mine on mine.follower_id = v and mine.following_id = f.follower_id
        join public.profiles q on q.id = f.follower_id and private.effective_status(q.account_status, q.suspended_until) = 'active'
       where f.following_id = p.id)
    select jsonb_build_object('count', (select count(*) from k),
             'items', coalesce((select jsonb_agg(private.pj(x.id)) from (select id from k order by created_at desc limit 3) x), '[]'::jsonb)));
end $$;

-- ── 6. search with operators ────────────────────────────────────────────
create or replace function public.search_posts(_q text default null, _from text default null, _since date default null, _until date default null,
  _has text default null, _min_likes integer default null, _sort text default 'top', _offset integer default 0, _limit integer default 30)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v uuid := (select auth.uid()); lim integer := least(greatest(coalesce(_limit, 30), 1), 50); off integer := least(greatest(coalesce(_offset, 0), 0), 970);
        q text := left(btrim(coalesce(_q, '')), 100); tsq tsquery; ids uuid[]; author uuid; items jsonb; n integer;
begin
  if q <> '' then
    tsq := websearch_to_tsquery('simple', q);
    if tsq is null or tsq::text = '' then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
    ids := private.search_post_ids(tsq, 2000);
  end if;
  if nullif(btrim(coalesce(_from, ''), '@ '), '') is not null then
    select p.id into author from public.profiles p where lower(p.handle) = lower(btrim(_from, '@ '));
    if author is null then return jsonb_build_object('items', '[]'::jsonb, 'next', null); end if;
  end if;
  select jsonb_agg(private.post_json(x.t, v) order by x.rn), count(*) into items, n from (
    select c.t, row_number() over (order by
             case when _sort = 'top' then private.t_engagement((c.t).resonate_count, (c.t).activate_count, (c.t).transmit_count, (c.t).codex_count, (c.t).reply_count, (c.t).dissonance_count) end desc nulls last,
             (c.t).created_at desc, (c.t).id desc) as rn
      from (select t from public.transmissions t
             where t.deleted_at is null and (ids is null or t.id = any (ids)) and (author is null or t.author_id = author)
               and (_since is null or t.created_at >= _since) and (_until is null or t.created_at < _until + 1)
               and (_min_likes is null or t.resonate_count >= _min_likes)
               and (_has is null
                    or (_has = 'media' and cardinality(t.media_urls) > 0)
                    or (_has = 'video' and exists (select 1 from unnest(t.media_urls) u where u ~* '\.(mp4|webm|mov)(\?|$)'))
                    or (_has = 'link' and t.link_url is not null))
               and not private.hidden_for_viewer(t, v)
             order by t.created_at desc limit 1000) c
     order by rn offset off limit lim) x;
  return jsonb_build_object('items', coalesce(items, '[]'::jsonb), 'next', case when n = lim and off + lim < 1000 then jsonb_build_object('offset', off + lim) end);
end $$;

-- ── privileges ──────────────────────────────────────────────────────────
do $$ declare f text; begin
  foreach f in array array['public.publish_posts(jsonb,jsonb)', 'public.set_reply_scope(uuid,text)', 'public.hide_reply(uuid,boolean)', 'public.my_lists(uuid)',
      'public.save_list(uuid,text,text,boolean)', 'public.delete_list(uuid)', 'public.set_list_member(uuid,uuid,boolean)', 'public.get_list(uuid)',
      'public.get_list_feed(uuid,timestamptz,uuid,integer)', 'public.set_post_alerts(uuid,boolean)', 'public.followers_you_know(text)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array['public.get_post_replies(uuid,text,integer,integer,boolean)', 'public.get_post_context(uuid)', 'public.get_quotes(uuid,integer,integer)',
      'public.get_post_revisions(uuid)', 'public.get_community_feed(uuid,text,text,uuid,integer,integer)', 'public.search_posts(text,text,date,date,text,integer,text,integer,integer)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;
