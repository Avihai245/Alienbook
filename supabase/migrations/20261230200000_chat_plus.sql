-- Chat: encrypted groups, broadcast channels (with the official Alienbook Chat welcome), delete for everyone,
-- disappearing messages, who-is-writing facts on requests, and push notifications without content.
-- Additive and idempotent. Rollback: supabase/rollback/20261230200000_chat_plus.down.sql
-- Direct messages and groups stay end-to-end encrypted (scheme "ab1", one key wrap per member). Channels are public
-- broadcasts: they are NOT end-to-end encrypted and the client says so.

-- One-line changes inside long functions: the current definition is edited in place, so nothing else can drift.
create or replace function pg_temp.patch(_fn regproc, _from text, _to text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(_fn);
begin
  if position(_to in d) > 0 then return; end if;
  if (length(d) - length(replace(d, _from, ''))) / length(_from) <> 1 then raise exception 'patch %: expected text not found exactly once: %', _fn, _from; end if;
  execute replace(d, _from, _to);
end $$;

insert into public.app_settings (key, value, is_public, description) values
  ('limits.group_members', '200', false, 'Most members one encrypted group can have'),
  ('limits.groups_per_day', '20', false, 'Groups one being can create in 24 hours'),
  ('limits.group_adds_per_day', '300', false, 'Beings one being can add to groups in 24 hours'),
  ('limits.dm_requests_per_day', '40', false, 'New chats one being can start in 24 hours with beings who do not follow them'),
  ('limits.channels_per_day', '5', false, 'Broadcast channels one being can create in 24 hours'),
  ('limits.channel_posts_per_hour', '60', false, 'Channel posts one being can publish in an hour')
on conflict (key) do nothing;

-- ───────────────────────── messages: delete for everyone, disappearing ─────────────────────────
alter table public.messages add column if not exists deleted_at timestamptz;
alter table public.messages add column if not exists expires_at timestamptz;
create index if not exists idx_messages_expires on public.messages (expires_at) where expires_at is not null;
alter table public.conversations add column if not exists message_ttl integer;
alter table public.conversations drop constraint if exists conversations_message_ttl_check;
alter table public.conversations add constraint conversations_message_ttl_check check (message_ttl is null or message_ttl in (86400, 604800, 7776000));
alter table public.conversation_members add column if not exists muted boolean not null default false;
grant update (muted) on public.conversation_members to authenticated;
-- Renaming goes through rename_group(), which checks the caller's role and leaves a line in the chat.
revoke update (title) on public.conversations from authenticated;

-- The database stamps the expiry from the conversation's timer; a client cannot choose it (no column grant).
create or replace function private.messages_stamp_expiry() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ttl integer;
begin
  select c.message_ttl into ttl from public.conversations c where c.id = new.conversation_id;
  new.expires_at := case when ttl is null then null else now() + make_interval(secs => ttl) end;
  return new;
end $$;
revoke all on function private.messages_stamp_expiry() from public, anon, authenticated;
drop trigger if exists messages_stamp_expiry on public.messages;
create trigger messages_stamp_expiry before insert on public.messages for each row execute function private.messages_stamp_expiry();

-- Who may read a row: members; in a group only what was sent since they joined; never after it expired.
create or replace function private.can_read_message(_conversation uuid, _created timestamptz, _expires timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select (_expires is null or _expires > now()) and exists (
    select 1 from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
     where cm.conversation_id = _conversation and cm.user_id = (select auth.uid())
       and (c.type = 'dm' or cm.joined_at <= _created));
$$;
revoke all on function private.can_read_message(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function private.can_read_message(uuid, timestamptz, timestamptz) to authenticated;
drop policy if exists messages_select on public.messages;
drop policy if exists "messages: member read" on public.messages;
create policy "messages: member read" on public.messages for select to authenticated
  using (private.can_read_message(conversation_id, created_at, expires_at));

-- A block stops direct messages. In a group two beings who blocked each other can both stay: the client folds the
-- blocked one's messages away. (create_group / add_group_members never let anyone pull in someone who blocked them.)
select pg_temp.patch('private.messages_block_guard',
  'if (select auth.uid()) is null then return new; end if;',
  'if (select auth.uid()) is null or (select c.type from public.conversations c where c.id = new.conversation_id) = ''group'' then return new; end if;');
-- No bell for a muted chat, or from someone in a block pair.
select pg_temp.patch('private.messages_after_insert',
  'where conversation_id = new.conversation_id and user_id <> new.sender_id loop',
  'where conversation_id = new.conversation_id and user_id <> new.sender_id and not muted and not private.is_blocked_pair(user_id, new.sender_id) loop');

-- Lines such as "Ana added Bo". Membership of an encrypted group must be visible to everyone in it.
-- actor_id and target_id carry no foreign key: a line may outlive its account (the name is then simply gone), and "set null"
-- would fight the cascade when an account and its conversations are deleted in one statement.
create table if not exists public.conversation_events (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  kind text not null check (kind in ('created', 'added', 'joined', 'left', 'removed', 'renamed', 'timer', 'admin')),
  actor_id uuid,
  target_id uuid,
  value text,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_conversation_events on public.conversation_events (conversation_id, created_at desc);
alter table public.conversation_events enable row level security;
revoke all on public.conversation_events from anon, authenticated;

-- Ids only, to the members-only channel of the conversation: "something about this chat changed, look again".
create or replace function private.poke_conversation(_conversation uuid, _event text, _payload jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return; end if;
  perform realtime.send(_payload, _event, 'dm:' || _conversation::text, true);
  for m in select cm.user_id from public.conversation_members cm where cm.conversation_id = _conversation and cm.request_state <> 'declined' loop
    perform realtime.send('{}'::jsonb, 'refresh', 'user:' || m::text, true);
  end loop;
end $$;
revoke all on function private.poke_conversation(uuid, text, jsonb) from public, anon, authenticated;
create or replace function private.conversation_event(_conversation uuid, _kind text, _actor uuid, _target uuid default null, _value text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.conversation_events (conversation_id, kind, actor_id, target_id, value) values (_conversation, _kind, _actor, _target, _value);
  perform private.poke_conversation(_conversation, 'members');
end $$;
revoke all on function private.conversation_event(uuid, text, uuid, uuid, text) from public, anon, authenticated;

create or replace function private.group_role(_conversation uuid, _user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when c.created_by = cm.user_id then 'owner' when cm.role = 'admin' then 'admin' else 'member' end
    from public.conversation_members cm join public.conversations c on c.id = cm.conversation_id
   where cm.conversation_id = _conversation and cm.user_id = _user and c.type = 'group';
$$;
revoke all on function private.group_role(uuid, uuid) from public, anon, authenticated;

create or replace function public.delete_message(_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); m record;
begin
  select * into m from public.messages where id = _message for update;
  if v is null or m.id is null or not public.is_conversation_member(m.conversation_id, v)
     or not (m.sender_id = v or coalesce(private.group_role(m.conversation_id, v), '') in ('owner', 'admin')) then
    raise exception 'you can only delete your own messages' using errcode = '42501';
  end if;
  if m.deleted_at is not null then return; end if;
  update public.messages set deleted_at = now(), ciphertext = null, nonce = null, media_path = null, media_nonce = null, media_type = null where id = _message;
  delete from public.message_reactions where message_id = _message;
  delete from public.message_key_copies where message_id = _message;
  perform private.poke_conversation(m.conversation_id, 'deleted', jsonb_build_object('id', _message));
end $$;

create or replace function public.set_message_timer(_conversation uuid, _seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t text; s integer := nullif(_seconds, 0); r text;
begin
  select c.type, cm.request_state into t, r from public.conversations c join public.conversation_members cm on cm.conversation_id = c.id and cm.user_id = v where c.id = _conversation;
  if t is null or r <> 'accepted' or (t = 'group' and private.group_role(_conversation, v) not in ('owner', 'admin')) then
    raise exception 'only an admin can change this' using errcode = '42501';
  end if;
  if s is not null and s not in (86400, 604800, 7776000) then raise exception 'choose 24 hours, 7 days or 90 days' using errcode = '22023'; end if;
  update public.conversations set message_ttl = s where id = _conversation and message_ttl is distinct from s;
  if found then perform private.conversation_event(_conversation, 'timer', v, null, coalesce(s, 0)::text); end if;
end $$;

-- ───────────────────────── groups ─────────────────────────
-- Adds the beings who may be added and answers with the ones who may not (they do not take messages from the caller).
create or replace function private.add_to_group(_conversation uuid, _by uuid, _users uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid; dm text; skipped jsonb := '[]'::jsonb; n integer; cap integer := private.setting_int('limits.group_members', 200);
begin
  perform 1 from public.conversations where id = _conversation for update;
  select count(*) into n from public.conversation_members where conversation_id = _conversation;
  if (select count(*) from private.rate_events e where e.user_id = _by and e.kind = 'group_adds' and e.at > now() - interval '1 day')
     + coalesce(cardinality(_users), 0) > private.setting_int('limits.group_adds_per_day', 300) then
    raise exception 'rate_limited: too many people added today, please try again tomorrow' using errcode = 'PT429';
  end if;
  for u in select distinct x from unnest(_users) x where x is not null and x <> _by loop
    continue when exists (select 1 from public.conversation_members where conversation_id = _conversation and user_id = u);
    dm := coalesce(private.who_can(u, 'dm'), 'everyone');
    if not exists (select 1 from public.profiles p where p.id = u and not p.is_demo) or not private.is_active_user(u)
       or private.is_blocked_pair(_by, u) or dm = 'nobody' or (dm in ('following', 'followed') and not private.follows(u, _by))
       or exists (select 1 from public.conversation_members m join public.conversations c on c.id = m.conversation_id
                   where m.user_id = u and m.request_state = 'declined' and c.created_by = _by) then
      skipped := skipped || to_jsonb(coalesce(private.handle_of(u), ''));
      continue;
    end if;
    if n >= cap then raise exception 'a group can have up to % members', cap using errcode = '22023'; end if;
    insert into public.conversation_members (conversation_id, user_id, request_state, joined_at, last_read_at)
    values (_conversation, u, case when private.follows(u, _by) then 'accepted' else 'pending' end, now(), now());
    insert into private.rate_events (user_id, kind) values (_by, 'group_adds');
    n := n + 1;
    perform private.conversation_event(_conversation, 'added', _by, u);
    perform private.notify(u, _by, 'message_request', 'conversation', _conversation,
      jsonb_build_object('handle', private.handle_of(_by), 'conversation_id', _conversation, 'group', true), 'message:' || _conversation);
  end loop;
  return skipped;
end $$;
revoke all on function private.add_to_group(uuid, uuid, uuid[]) from public, anon, authenticated;

create or replace function private.group_title(_title text) returns text
language plpgsql immutable set search_path = '' as $$
declare t text := btrim(regexp_replace(coalesce(_title, ''), '[[:cntrl:]]', '', 'g'));
begin
  if char_length(t) not between 1 and 60 then raise exception 'give it a name of 1 to 60 characters' using errcode = '22023'; end if;
  return t;
end $$;
revoke all on function private.group_title(text) from public, anon, authenticated;

create or replace function public.create_group(_title text, _members uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); cid uuid; t text := private.group_title(_title); skipped jsonb;
begin
  if v is null then raise exception 'sign in to message' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to message right now' using errcode = '42501'; end if;
  perform private.rate_limit('groups', (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'groups' and e.at > now() - interval '1 day'),
                             private.setting_int('limits.groups_per_day', 20));
  insert into private.rate_events (user_id, kind) values (v, 'groups');
  insert into public.conversations (type, title, created_by) values ('group', t, v) returning id into cid;
  insert into public.conversation_members (conversation_id, user_id, role, request_state, joined_at, last_read_at) values (cid, v, 'admin', 'accepted', now(), now());
  perform private.conversation_event(cid, 'created', v, null, t);
  skipped := private.add_to_group(cid, v, _members);
  return jsonb_build_object('id', cid, 'skipped', skipped);
end $$;

create or replace function public.add_group_members(_conversation uuid, _members uuid[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if coalesce(private.group_role(_conversation, v), '') not in ('owner', 'admin') or not private.is_active_user(v) then
    raise exception 'only an admin can add people' using errcode = '42501';
  end if;
  return jsonb_build_object('skipped', private.add_to_group(_conversation, v, _members));
end $$;

-- Leave (yourself) or remove (admins; nobody removes the owner). The last one out closes the group.
create or replace function public.remove_group_member(_conversation uuid, _user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); mine text := private.group_role(_conversation, v); theirs text := private.group_role(_conversation, _user); heir uuid;
begin
  if mine is null or theirs is null then raise exception 'group not found' using errcode = '42501'; end if;
  if _user <> v and (mine = 'member' or theirs = 'owner' or (theirs = 'admin' and mine <> 'owner')) then
    raise exception 'only an admin can remove people' using errcode = '42501';
  end if;
  delete from public.conversation_members where conversation_id = _conversation and user_id = _user;
  delete from public.notifications where user_id = _user and dedupe_key = 'message:' || _conversation;
  if theirs = 'owner' then
    select user_id into heir from public.conversation_members where conversation_id = _conversation and request_state = 'accepted'
     order by (role = 'admin') desc, joined_at limit 1;
    if heir is null then delete from public.conversations where id = _conversation; return; end if;
    update public.conversations set created_by = heir where id = _conversation;
    update public.conversation_members set role = 'admin' where conversation_id = _conversation and user_id = heir;
  end if;
  perform private.conversation_event(_conversation, case when _user = v then 'left' else 'removed' end, v, _user);
end $$;

-- An account that is deleted hands its groups on first, so nobody else's group disappears with it.
create or replace function private.hand_over_groups() returns trigger
language plpgsql security definer set search_path = '' as $$
declare g uuid; heir uuid;
begin
  for g in select id from public.conversations where type = 'group' and created_by = old.id loop
    select user_id into heir from public.conversation_members where conversation_id = g and request_state = 'accepted' and user_id <> old.id
       and exists (select 1 from public.profiles p where p.id = user_id)
     order by (role = 'admin') desc, joined_at limit 1;
    if heir is null then continue; end if; -- nobody left: the group goes with its owner
    update public.conversations set created_by = heir where id = g;
    update public.conversation_members set role = 'admin' where conversation_id = g and user_id = heir;
  end loop;
  return old;
end $$;
revoke all on function private.hand_over_groups() from public, anon, authenticated;
drop trigger if exists profiles_hand_over_groups on public.profiles;
create trigger profiles_hand_over_groups before delete on public.profiles for each row execute function private.hand_over_groups();

create or replace function public.set_group_admin(_conversation uuid, _user uuid, _on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(private.group_role(_conversation, (select auth.uid())), '') <> 'owner' then raise exception 'only the owner can choose admins' using errcode = '42501'; end if;
  if coalesce(private.group_role(_conversation, _user), 'owner') = 'owner' then raise exception 'member not found' using errcode = '22023'; end if;
  update public.conversation_members set role = case when _on then 'admin' else 'member' end where conversation_id = _conversation and user_id = _user;
  perform private.conversation_event(_conversation, 'admin', (select auth.uid()), _user, case when _on then 'on' else 'off' end);
end $$;

create or replace function public.rename_group(_conversation uuid, _title text) returns void
language plpgsql security definer set search_path = '' as $$
declare t text := private.group_title(_title);
begin
  if coalesce(private.group_role(_conversation, (select auth.uid())), '') not in ('owner', 'admin') then raise exception 'only an admin can rename the group' using errcode = '42501'; end if;
  update public.conversations set title = t where id = _conversation;
  perform private.conversation_event(_conversation, 'renamed', (select auth.uid()), null, t);
end $$;

-- The creator's direct delete on conversation_members would skip the event line and the owner rules.
drop policy if exists "members: self or creator delete" on public.conversation_members;
revoke delete on public.conversation_members from authenticated;

-- Declining a group invitation takes the being out, so nothing is encrypted to them.
create or replace function public.respond_message_request(_conversation uuid, _accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); t text;
begin
  if v is null then raise exception 'sign in to message' using errcode = '28000'; end if;
  select c.type into t from public.conversations c join public.conversation_members cm on cm.conversation_id = c.id
   where c.id = _conversation and cm.user_id = v and cm.request_state = 'pending';
  if t = 'group' and not _accept then
    perform public.remove_group_member(_conversation, v);
  elsif t is not null then
    update public.conversation_members set request_state = case when _accept then 'accepted' else 'declined' end
     where conversation_id = _conversation and user_id = v and request_state = 'pending';
    if t = 'group' then perform private.conversation_event(_conversation, 'joined', v, v); end if;
  end if;
  return jsonb_build_object('accepted', _accept);
end $$;

create or replace function public.conversation_log(_conversation uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'actor_id', e.actor_id, 'target_id', e.target_id, 'value', e.value, 'created_at', e.created_at,
           'actor', (select p.display_name from public.profiles p where p.id = e.actor_id), 'target', (select p.display_name from public.profiles p where p.id = e.target_id))
           order by e.created_at), '[]'::jsonb)
    from (select x.* from public.conversation_events x join public.conversation_members cm on cm.conversation_id = x.conversation_id and cm.user_id = (select auth.uid())
           where x.conversation_id = _conversation and x.created_at >= cm.joined_at order by x.created_at desc limit 200) e;
$$;

-- get_inbox: groups appear as soon as they exist, with roles, timer and deleted marks.
select pg_temp.patch('public.get_inbox', $a$'last_message_at', c.last_message_at,$a$, $b$'last_message_at', c.last_message_at, 'message_ttl', c.message_ttl, 'muted', me.muted, 'my_role', me.role,$b$);
select pg_temp.patch('public.get_inbox', $a$'media_type', m.media_type, 'created_at', m.created_at)$a$, $b$'media_type', m.media_type, 'created_at', m.created_at, 'deleted_at', m.deleted_at)$b$);
select pg_temp.patch('public.get_inbox', $a$'request_state', cm.request_state,$a$, $b$'request_state', cm.request_state, 'role', cm.role,$b$);
select pg_temp.patch('public.get_inbox', $a$_conversation is not null or exists$a$, $b$_conversation is not null or c.type = 'group' or exists$b$);

-- start_conversation runs as its owner, which skipped the daily limit on new chats with people who don't follow back.
select pg_temp.patch('public.start_conversation', $a$  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key)$a$, $b$  if state = 'pending' then
    perform private.rate_limit('dm_requests', (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'dm_requests' and e.at > now() - interval '1 day'),
                               private.setting_int('limits.dm_requests_per_day', 40));
    insert into private.rate_events (user_id, kind) values (v, 'dm_requests');
  end if;
  insert into public.conversations (type, created_by, dm_key) values ('dm', v, key)$b$);

-- ───────────────────────── who is writing to me ─────────────────────────
-- Shown on a message request: facts anyone could look up on the profile, plus how many people I follow follow them.
create or replace function public.chat_trust(_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('since', p.created_at, 'followers', p.followers_count, 'posts', p.posts_count,
           'karma', (select k.post_karma + k.comment_karma from public.user_karma(p.id) k),
           'mutuals', (select count(*) from public.follows a join public.follows b on b.follower_id = a.following_id
                        where a.follower_id = (select auth.uid()) and b.following_id = p.id))
    from public.profiles p
   where p.id = _user and (select auth.uid()) is not null and not private.is_blocked_pair(_user, (select auth.uid()))
     and exists (select 1 from public.conversation_members x join public.conversation_members y on y.conversation_id = x.conversation_id
                  where x.user_id = (select auth.uid()) and y.user_id = _user);
$$;

-- ───────────────────────── broadcast channels ─────────────────────────
create table if not exists public.broadcast_channels (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9_]{3,30}$'),
  name text not null check (char_length(name) between 1 and 60),
  about text not null default '' check (char_length(about) <= 300),
  owner_id uuid references public.profiles(id) on delete cascade,
  is_official boolean not null default false,
  welcome text check (char_length(welcome) <= 2000),
  followers_count integer not null default 0,
  last_post_at timestamptz,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  check (is_official or owner_id is not null)
);
create table if not exists public.broadcast_followers (
  channel_id uuid not null references public.broadcast_channels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  muted boolean not null default false,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (channel_id, user_id)
);
create index if not exists idx_broadcast_followers_user on public.broadcast_followers (user_id);
create table if not exists public.broadcast_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.broadcast_channels(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  image_url text check (char_length(image_url) <= 500),
  created_at timestamptz not null default now(),
  check (body <> '' or image_url is not null)
);
create index if not exists idx_broadcast_posts on public.broadcast_posts (channel_id, created_at desc);
create index if not exists idx_broadcast_channels_owner on public.broadcast_channels (owner_id);
create index if not exists idx_broadcast_posts_author on public.broadcast_posts (author_id);
-- Reached only through the functions below.
alter table public.broadcast_channels enable row level security;
alter table public.broadcast_followers enable row level security;
alter table public.broadcast_posts enable row level security;
revoke all on public.broadcast_channels, public.broadcast_followers, public.broadcast_posts from anon, authenticated;

create or replace function private.broadcast_count() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.broadcast_channels set followers_count = followers_count + 1 where id = new.channel_id;
  else update public.broadcast_channels set followers_count = greatest(0, followers_count - 1) where id = old.channel_id; end if;
  return null;
end $$;
revoke all on function private.broadcast_count() from public, anon, authenticated;
drop trigger if exists broadcast_followers_count on public.broadcast_followers;
create trigger broadcast_followers_count after insert or delete on public.broadcast_followers for each row execute function private.broadcast_count();

create or replace function private.is_chat_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role((select auth.uid()), array['super_admin','admin','moderator']) and private.mfa_ok();
$$;
revoke all on function private.is_chat_staff() from public, anon, authenticated;

create or replace function private.channel_json(c public.broadcast_channels) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'about', c.about, 'official', c.is_official, 'followers', c.followers_count,
    'created_at', c.created_at, 'owner', case when c.owner_id is null then null else private.pj(c.owner_id) end,
    'can_post', coalesce(c.owner_id = (select auth.uid()), false) or (c.is_official and private.is_chat_staff()),
    'staff', private.is_chat_staff(),
    'following', f.user_id is not null, 'muted', coalesce(f.muted, false), 'joined_at', f.joined_at, 'last_read_at', f.last_read_at,
    'welcome', case when f.user_id is not null then c.welcome end,
    'last_post', (select jsonb_build_object('body', left(p.body, 200), 'image', p.image_url is not null, 'created_at', p.created_at)
                    from public.broadcast_posts p where p.channel_id = c.id order by p.created_at desc limit 1),
    'unread', case when f.user_id is null then 0 else
        (select count(*) from (select 1 from public.broadcast_posts p where p.channel_id = c.id and p.author_id is distinct from f.user_id
                                  and p.created_at > coalesce(f.last_read_at, f.joined_at) limit 100) q)
        + case when f.last_read_at is null and c.welcome is not null then 1 else 0 end end)
    from (select 1) one left join public.broadcast_followers f on f.channel_id = c.id and f.user_id = (select auth.uid());
$$;
revoke all on function private.channel_json(public.broadcast_channels) from public, anon, authenticated;

create or replace function public.my_channels() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.channel_json(c) order by greatest(coalesce(c.last_post_at, f.joined_at), f.joined_at) desc), '[]'::jsonb)
    from public.broadcast_followers f join public.broadcast_channels c on c.id = f.channel_id
   where f.user_id = (select auth.uid()) and c.removed_at is null;
$$;
create or replace function public.get_channel(_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.channel_json(c) from public.broadcast_channels c
   where c.slug = lower(_slug) and c.removed_at is null and (c.owner_id is null or not private.is_blocked_pair(c.owner_id, (select auth.uid())));
$$;
create or replace function public.discover_channels(_q text default '') returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.channel_json(x)), '[]'::jsonb) from (
    select c.* from public.broadcast_channels c
     where c.removed_at is null and (c.is_official or c.last_post_at is not null or btrim(coalesce(_q, '')) <> '')
       and (c.owner_id is null or (private.is_active_user(c.owner_id) and not private.is_blocked_pair(c.owner_id, (select auth.uid()))))
       and (btrim(coalesce(_q, '')) = '' or position(lower(btrim(_q)) in lower(c.name || ' ' || c.slug || ' ' || c.about)) > 0)
     order by c.followers_count desc, c.created_at desc limit 40) x;
$$;
create or replace function public.channel_posts(_channel uuid, _before timestamptz default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'body', p.body, 'image_url', p.image_url, 'created_at', p.created_at) order by p.created_at desc), '[]'::jsonb)
    from (select x.* from public.broadcast_posts x join public.broadcast_channels c on c.id = x.channel_id
           where x.channel_id = _channel and c.removed_at is null and (_before is null or x.created_at < _before)
             and (c.owner_id is null or not private.is_blocked_pair(c.owner_id, (select auth.uid())))
           order by x.created_at desc limit 50) p;
$$;

create or replace function public.create_channel(_name text, _slug text, _about text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); s text := lower(btrim(coalesce(_slug, ''))); n text := private.group_title(_name); c public.broadcast_channels;
begin
  if v is null then raise exception 'sign in to open a channel' using errcode = '28000'; end if;
  if not private.is_active_user(v) then raise exception 'account is not allowed to open channels right now' using errcode = '42501'; end if;
  if s !~ '^[a-z0-9_]{3,30}$' then raise exception 'the link can use 3 to 30 letters, numbers and _' using errcode = '22023'; end if;
  if regexp_replace(lower(n || s), '[^a-z0-9]', '', 'g') ~ '[l1i][i1l]enb[o0]+k' then raise exception 'that name belongs to Alienbook' using errcode = '22023'; end if;
  if exists (select 1 from public.broadcast_channels where slug = s) then raise exception 'that link is taken' using errcode = '23505'; end if;
  perform private.rate_limit('channels', (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'channels' and e.at > now() - interval '1 day'),
                             private.setting_int('limits.channels_per_day', 5));
  insert into private.rate_events (user_id, kind) values (v, 'channels');
  insert into public.broadcast_channels (slug, name, about, owner_id) values (s, n, left(btrim(coalesce(_about, '')), 300), v) returning * into c;
  insert into public.broadcast_followers (channel_id, user_id, last_read_at) values (c.id, v, now());
  return private.channel_json(c);
end $$;

create or replace function public.follow_channel(_channel uuid, _on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.broadcast_channels;
begin
  if v is null then raise exception 'sign in to follow channels' using errcode = '28000'; end if;
  select * into c from public.broadcast_channels where id = _channel and removed_at is null;
  if c.id is null or (c.owner_id is not null and private.is_blocked_pair(c.owner_id, v)) then raise exception 'channel not found' using errcode = '42501'; end if;
  if _on then insert into public.broadcast_followers (channel_id, user_id) values (_channel, v) on conflict do nothing;
  elsif c.owner_id is distinct from v then delete from public.broadcast_followers where channel_id = _channel and user_id = v; end if;
end $$;
create or replace function public.channel_seen(_channel uuid) returns void
language sql security definer set search_path = '' as $$
  update public.broadcast_followers set last_read_at = now() where channel_id = _channel and user_id = (select auth.uid());
$$;
create or replace function public.mute_channel(_channel uuid, _on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.broadcast_followers set muted = _on where channel_id = _channel and user_id = (select auth.uid());
$$;

create or replace function public.post_to_channel(_channel uuid, _body text, _image_url text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid()); c public.broadcast_channels; p public.broadcast_posts; b text := btrim(coalesce(_body, '')); m uuid;
begin
  select * into c from public.broadcast_channels where id = _channel and removed_at is null;
  if v is null or c.id is null or not (coalesce(c.owner_id = v, false) or (c.is_official and private.is_chat_staff())) or not private.is_active_user(v) then
    raise exception 'only the channel''s owner can post here' using errcode = '42501';
  end if;
  if b = '' and _image_url is null then raise exception 'write something first' using errcode = '22023'; end if;
  if char_length(b) > 4000 then raise exception 'posts are limited to 4000 characters' using errcode = '22001'; end if;
  -- only a picture this being uploaded to Alienbook
  if _image_url is not null and _image_url !~ ('^https?://[^/]+/storage/v1/object/public/post-media/' || v::text || '/[A-Za-z0-9._-]+$') then
    raise exception 'invalid picture' using errcode = '22023';
  end if;
  perform private.rate_limit('posts', (select count(*) from private.rate_events e where e.user_id = v and e.kind = 'channel_posts' and e.at > now() - interval '1 hour'),
                             private.setting_int('limits.channel_posts_per_hour', 60));
  insert into private.rate_events (user_id, kind) values (v, 'channel_posts');
  insert into public.broadcast_posts (channel_id, author_id, body, image_url) values (_channel, v, b, _image_url) returning * into p;
  update public.broadcast_channels set last_post_at = p.created_at where id = _channel;
  update public.broadcast_followers set last_read_at = p.created_at where channel_id = _channel and user_id = v;
  -- a nudge to the most recent followers who are likely online; everyone else sees it the next time they look
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    for m in select f.user_id from public.broadcast_followers f join public.profiles x on x.id = f.user_id
              where f.channel_id = _channel and f.user_id <> v and not f.muted order by x.last_active_at desc nulls last limit 500 loop
      perform realtime.send('{}'::jsonb, 'refresh', 'user:' || m::text, true);
    end loop;
  end if;
  return jsonb_build_object('id', p.id, 'body', p.body, 'image_url', p.image_url, 'created_at', p.created_at);
end $$;
create or replace function public.delete_channel_post(_post uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.broadcast_channels;
begin
  select x.* into c from public.broadcast_channels x join public.broadcast_posts p on p.channel_id = x.id where p.id = _post;
  if c.id is null or not (coalesce(c.owner_id = (select auth.uid()), false) or private.is_chat_staff()) then raise exception 'post not found' using errcode = '42501'; end if;
  delete from public.broadcast_posts where id = _post;
  update public.broadcast_channels set last_post_at = (select max(created_at) from public.broadcast_posts where channel_id = c.id) where id = c.id;
end $$;
-- The owner closes a channel; staff can take one down. The official channel stays.
create or replace function public.close_channel(_channel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.broadcast_channels;
begin
  select * into c from public.broadcast_channels where id = _channel;
  if c.id is null or c.is_official or not (coalesce(c.owner_id = (select auth.uid()), false) or private.is_chat_staff()) then raise exception 'channel not found' using errcode = '42501'; end if;
  update public.broadcast_channels set removed_at = now() where id = _channel;
end $$;

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type = any (array['transmission','profile','channel','comment','message','community','broadcast']));
-- The report trigger runs as the reporter, who cannot read the table itself.
create or replace function private.is_open_channel(_channel uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.broadcast_channels c where c.id = _channel and c.removed_at is null);
$$;
revoke all on function private.is_open_channel(uuid) from public, anon;
grant execute on function private.is_open_channel(uuid) to authenticated;
select pg_temp.patch('private.reports_before_insert', $a$  elsif new.target_type = 'community' then$a$, $b$  elsif new.target_type = 'broadcast' then
    if tid is null or not private.is_open_channel(tid) then
      raise exception 'report target not found' using errcode = '22023';
    end if;
  elsif new.target_type = 'community' then$b$);
select pg_temp.patch('private.admin_report_subject', $a$    when 'message' then$a$, $b$    when 'broadcast' then (select c.owner_id from public.broadcast_channels c where c.id = private.try_uuid(_rep.target_id))
    when 'message' then$b$);
select pg_temp.patch('private.admin_report_target', $a$  elsif _type = 'message' then$a$, $b$  elsif _type = 'broadcast' then
    select jsonb_build_object('kind', 'broadcast', 'id', c.id, 'slug', c.slug, 'name', c.name, 'about', c.about, 'owner', private.admin_profile_mini(c.owner_id))
      into r from public.broadcast_channels c where c.id = u;
  elsif _type = 'message' then$b$);
select pg_temp.patch('public.admin_list_reports', $a$'community','message','channel')$a$, $b$'community','message','channel','broadcast')$b$);

-- ── the official channel: every new account follows it, and its welcome is the first message in the inbox ──
insert into public.broadcast_channels (slug, name, about, is_official, welcome) values ('alienbook', 'Alienbook Chat', 'News and tips from the Alienbook team.', true,
'Welcome to Alienbook Chat, {name} 👽

You''re in. No phone number, nothing to set up.

💬 Write to anyone by name
🔒 Chats and groups are end-to-end encrypted. Not even we can read them
🎤 Send photos and voice messages
👥 Start a group, or open your own channel
🌍 Someone writes in another language? Tap the message and choose Translate

Tap the pencil to start your first chat.')
on conflict (slug) do nothing;

create or replace function private.join_official_channel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_demo then
    insert into public.broadcast_followers (channel_id, user_id) select c.id, new.id from public.broadcast_channels c where c.is_official and c.removed_at is null on conflict do nothing;
  end if;
  return null;
exception when others then return null;   -- a welcome must never stand in the way of a sign-up
end $$;
revoke all on function private.join_official_channel() from public, anon, authenticated;
drop trigger if exists profiles_join_official_channel on public.profiles;
create trigger profiles_join_official_channel after insert on public.profiles for each row execute function private.join_official_channel();
insert into public.broadcast_followers (channel_id, user_id)
  select c.id, p.id from public.broadcast_channels c cross join public.profiles p where c.is_official and not p.is_demo on conflict do nothing;

-- The Messages badge also counts unread channel posts (muted channels stay quiet).
create or replace function private.channels_unread() returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(
      (select count(*) from (select 1 from public.broadcast_posts p where p.channel_id = c.id and p.author_id is distinct from f.user_id
                                and p.created_at > coalesce(f.last_read_at, f.joined_at) limit 100) q)
      + case when f.last_read_at is null and c.welcome is not null then 1 else 0 end), 0)::bigint
    from public.broadcast_followers f join public.broadcast_channels c on c.id = f.channel_id
   where f.user_id = (select auth.uid()) and not f.muted and c.removed_at is null;
$$;
revoke all on function private.channels_unread() from public, anon;
grant execute on function private.channels_unread() to authenticated;
select pg_temp.patch('public.get_unread_counts', $a$and cm.request_state <> 'declined'),$a$, $b$and cm.request_state <> 'declined') + private.channels_unread(),$b$);

-- ───────────────────────── push notifications (no content, no names) ─────────────────────────
-- The push carries no payload at all: Google, Apple and Mozilla learn only that something arrived.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_push_at timestamptz
);
create index if not exists idx_push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
create table if not exists private.push_keys (id boolean primary key default true check (id), public_key text not null, private_jwk jsonb not null, created_at timestamptz not null default now());
revoke all on private.push_keys from public, anon, authenticated;

create or replace function public.push_public_key() returns text
language sql stable security definer set search_path = '' as $$ select public_key from private.push_keys $$;
create or replace function public.save_push(_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'sign in first' using errcode = '28000'; end if;
  -- only the browsers' own push services: the server later calls this address
  if char_length(_endpoint) > 1000 or _endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then
    raise exception 'this browser''s notifications are not supported' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (endpoint, user_id) values (_endpoint, v) on conflict (endpoint) do update set user_id = excluded.user_id, created_at = now();
  delete from public.push_subscriptions s where s.user_id = v and s.endpoint in (select x.endpoint from public.push_subscriptions x where x.user_id = v order by x.created_at desc offset 10);
end $$;
create or replace function public.drop_push(_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subscriptions where endpoint = _endpoint and user_id = (select auth.uid()) $$;

-- Server side of the push function (service_role only).
create or replace function public.push_keys_get() returns jsonb
language sql stable security definer set search_path = '' as $$ select jsonb_build_object('public_key', public_key, 'private_jwk', private_jwk) from private.push_keys $$;
create or replace function public.push_keys_init(_public text, _private jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin insert into private.push_keys (public_key, private_jwk) values (_public, _private) on conflict do nothing; return public.push_keys_get(); end $$;
create or replace function public.push_targets(_conversation uuid, _sender uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare out text[];
begin
  -- one push per device every 20 seconds is enough: the notification on the phone is a single line that is replaced
  with hit as (
    update public.push_subscriptions s set last_push_at = now()
      from public.conversation_members cm
     where cm.conversation_id = _conversation and cm.user_id = s.user_id and cm.user_id <> _sender and cm.request_state <> 'declined' and not cm.muted
       and not private.is_blocked_pair(cm.user_id, _sender) and (s.last_push_at is null or s.last_push_at < now() - interval '20 seconds')
    returning s.endpoint)
  select array_agg(endpoint) into out from hit;
  return coalesce(out, '{}');
end $$;
create or replace function public.push_gone(_endpoints text[]) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subscriptions where endpoint = any (_endpoints) $$;
revoke all on function public.push_keys_get(), public.push_keys_init(text, jsonb), public.push_targets(uuid, uuid), public.push_gone(text[]) from public, anon, authenticated;
grant execute on function public.push_keys_get(), public.push_keys_init(text, jsonb), public.push_targets(uuid, uuid), public.push_gone(text[]) to service_role;

create or replace function private.push_new_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_subscriptions s join public.conversation_members cm on cm.user_id = s.user_id
              where cm.conversation_id = new.conversation_id and cm.user_id <> new.sender_id) then
    perform net.http_post(url := 'https://ubkpgylpykejjeserkev.supabase.co/functions/v1/push', headers := private.cron_headers() || '{"Content-Type":"application/json"}'::jsonb,
                          body := jsonb_build_object('conversation', new.conversation_id, 'sender', new.sender_id), timeout_milliseconds := 10000);
  end if;
  return null;
exception when others then return null;   -- a message is delivered whether or not the push goes out
end $$;
revoke all on function private.push_new_message() from public, anon, authenticated;
drop trigger if exists messages_push on public.messages;
create trigger messages_push after insert on public.messages for each row execute function private.push_new_message();

-- ───────────────────────── housekeeping ─────────────────────────
create or replace function private.purge_expired_messages() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin delete from public.messages where expires_at < now(); get diagnostics n = row_count; return n; end $$;
revoke all on function private.purge_expired_messages() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('chat-purge-expired', '*/15 * * * *', 'select private.purge_expired_messages()');
  end if;
end $$;

-- ───────────────────────── who may call what ─────────────────────────
do $$
declare f text;
begin
  foreach f in array array['delete_message(uuid)', 'set_message_timer(uuid,integer)', 'create_group(text,uuid[])', 'add_group_members(uuid,uuid[])', 'remove_group_member(uuid,uuid)',
    'set_group_admin(uuid,uuid,boolean)', 'rename_group(uuid,text)', 'respond_message_request(uuid,boolean)', 'conversation_log(uuid)', 'chat_trust(uuid)', 'my_channels()',
    'get_channel(text)', 'discover_channels(text)', 'channel_posts(uuid,timestamptz)', 'create_channel(text,text,text)', 'follow_channel(uuid,boolean)', 'channel_seen(uuid)',
    'mute_channel(uuid,boolean)', 'post_to_channel(uuid,text,text)', 'delete_channel_post(uuid)', 'close_channel(uuid)', 'push_public_key()', 'save_push(text)', 'drop_push(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
