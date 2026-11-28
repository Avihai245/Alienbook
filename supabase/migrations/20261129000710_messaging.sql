-- Alienbook production readiness: end-to-end encrypted direct messages (scheme "ab1").
-- Additive and idempotent. Rollback: supabase/rollback/20261129000710_messaging.down.sql
--
-- The server only ever stores public keys and ciphertext. Nothing here can decrypt a message.
--
-- Key format (user_keys.public_key):
--   ab1:p256:<base64 of the 65-byte uncompressed P-256 point>   (written by the new client)
--   <44-char base64 of a 32-byte X25519 key>                     (legacy v0, NaCl box; still accepted so an
--                                                                  older client keeps working during deploy)
-- Message format (messages.ciphertext / nonce): see src/features/messaging/crypto.ts.

-- ───────────────────────── user_keys: validation ─────────────────────────
-- The owner may only publish their own key in a known format; the server stamps when it changed
-- (clients show "safety number changed" based on it, so the client can't backdate it).
create or replace function private.user_keys_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'encryption keys are published as yourself' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.user_id is distinct from old.user_id then
    raise exception 'encryption keys are published as yourself' using errcode = '42501';
  end if;
  if new.public_key is null or new.public_key !~ '^(ab1:p256:[A-Za-z0-9+/]{87}=|[A-Za-z0-9+/]{43}=)$' then
    raise exception 'unsupported encryption key format' using errcode = '22023';
  end if;
  new.created_at := now();
  return new;
end $$;
revoke execute on function private.user_keys_before_write() from public, anon, authenticated;
drop trigger if exists user_keys_before_write on public.user_keys;
create trigger user_keys_before_write before insert or update on public.user_keys
  for each row execute function private.user_keys_before_write();

-- ───────────────────────── messages: payload shape ─────────────────────────
-- Runs after private.messages_before_insert (trigger names sort alphabetically).
-- Attachments must live in the sender's own folder of this conversation in chat-media
-- (the storage policy already restricts uploads to <conversation_id>/<uid>/...).
create or replace function private.messages_validate_payload() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted() then return new; end if;
  if new.ciphertext is null or char_length(new.ciphertext) = 0 then
    raise exception 'messages must be end-to-end encrypted' using errcode = '22023';
  end if;
  if char_length(new.ciphertext) > 65536 then raise exception 'message is too long' using errcode = '22001'; end if;
  if new.nonce is not null and char_length(new.nonce) > 64 then raise exception 'invalid message nonce' using errcode = '22023'; end if;
  if new.media_path is not null then
    if new.media_path !~ ('^' || new.conversation_id::text || '/' || new.sender_id::text || '/[A-Za-z0-9._-]{1,128}$') then
      raise exception 'invalid attachment path' using errcode = '22023';
    end if;
    if new.media_type is null or new.media_type not in ('image', 'video', 'audio', 'file') then
      raise exception 'invalid attachment type' using errcode = '22023';
    end if;
    if new.media_nonce is null or char_length(new.media_nonce) > 64 then
      raise exception 'invalid attachment nonce' using errcode = '22023';
    end if;
  elsif new.media_type is not null or new.media_nonce is not null then
    raise exception 'attachment details without an attachment' using errcode = '22023';
  end if;
  return new;
end $$;
revoke execute on function private.messages_validate_payload() from public, anon, authenticated;
drop trigger if exists messages_validate_payload on public.messages;
create trigger messages_validate_payload before insert on public.messages
  for each row execute function private.messages_validate_payload();

-- ───────────────────────── message reactions: integrity ─────────────────────────
-- The RLS insert policy only checked membership of the row's conversation_id. Also require that the
-- message belongs to that conversation, that the reactor accepted the conversation, no block, a sane
-- emoji, and a rate limit. Deleting your own reaction is already covered by "reactions: self delete".
create or replace function private.message_reactions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
declare msg_conv uuid; msg_sender uuid; st text;
begin
  if private.is_trusted() then return new; end if;
  new.created_at := now();
  if new.user_id is distinct from (select auth.uid()) then
    raise exception 'reactions are added as yourself' using errcode = '42501';
  end if;
  if not private.is_active_user(new.user_id) then
    raise exception 'account is not allowed to react right now' using errcode = '42501';
  end if;
  select m.conversation_id, m.sender_id into msg_conv, msg_sender from public.messages m where m.id = new.message_id;
  if msg_conv is null or msg_conv <> new.conversation_id then
    raise exception 'message not found' using errcode = '42501';
  end if;
  select cm.request_state into st from public.conversation_members cm
   where cm.conversation_id = new.conversation_id and cm.user_id = new.user_id;
  if st is null then raise exception 'message not found' using errcode = '42501'; end if;
  if st <> 'accepted' then raise exception 'accept the message request before reacting' using errcode = '42501'; end if;
  if private.is_blocked_pair(new.user_id, msg_sender) then
    raise exception 'you cannot react to this message' using errcode = '42501';
  end if;
  if char_length(coalesce(new.emoji, '')) not between 1 and 16 or new.emoji ~ '[[:space:][:cntrl:]<>&"'']' then
    raise exception 'invalid reaction' using errcode = '22023';
  end if;
  perform private.rate_limit('reactions',
    (select count(*) from public.message_reactions r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour'),
    private.setting_int('limits.reactions_per_hour', 600));
  return new;
end $$;
revoke execute on function private.message_reactions_before_insert() from public, anon, authenticated;
drop trigger if exists message_reactions_before_insert on public.message_reactions;
create trigger message_reactions_before_insert before insert on public.message_reactions
  for each row execute function private.message_reactions_before_insert();

-- ───────────────────────── reports on messages ─────────────────────────
-- Only a member of the conversation may report a message (and not their own). The sender becomes the
-- report's target owner for the moderation queue. The server cannot read the message: a reporter may
-- voluntarily paste the decrypted text into details (the client labels it as reporter-supplied).
-- SECURITY INVOKER on purpose: private.is_trusted() is true inside a definer function, and the
-- reporter's own RLS already hides messages of conversations they are not in.
create or replace function private.reports_message_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare mid uuid; conv uuid; sender uuid;
begin
  if new.target_type <> 'message' or private.is_trusted() then return new; end if;
  begin mid := new.target_id::uuid; exception when others then raise exception 'message not found' using errcode = '42501'; end;
  select m.conversation_id, m.sender_id into conv, sender from public.messages m where m.id = mid;
  if conv is null or not exists (select 1 from public.conversation_members cm where cm.conversation_id = conv and cm.user_id = new.reporter_id) then
    raise exception 'message not found' using errcode = '42501';
  end if;
  if sender = new.reporter_id then raise exception 'you cannot report your own message' using errcode = '22023'; end if;
  new.target_owner_id := sender;
  return new;
end $$;
revoke execute on function private.reports_message_guard() from public, anon, authenticated;
drop trigger if exists reports_message_guard on public.reports;
create trigger reports_message_guard before insert on public.reports
  for each row when (new.target_type = 'message') execute function private.reports_message_guard();

-- ───────────────────────── inbox RPC ─────────────────────────
-- One round trip for the chat list: my membership state, unread count, the newest message's ciphertext
-- (the client decrypts the preview), and each other member with their published public key and block
-- state. Conversations without any message are hidden from the list (a request with no message yet is
-- not shown to its recipient); passing _conversation returns that one conversation even when empty.
create or replace function public.get_inbox(_conversation uuid default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x ->> 'last_message_at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', c.id, 'type', c.type, 'title', c.title, 'created_by', c.created_by, 'created_at', c.created_at,
      'last_message_at', c.last_message_at,
      'request_state', me.request_state, 'last_read_at', me.last_read_at,
      'unread', (select count(*) from public.messages m
                  where m.conversation_id = c.id and m.sender_id <> me.user_id and m.created_at > me.last_read_at),
      'last_message', (select jsonb_build_object('id', m.id, 'sender_id', m.sender_id, 'ciphertext', m.ciphertext, 'nonce', m.nonce,
                                                 'media_type', m.media_type, 'created_at', m.created_at)
                         from public.messages m where m.conversation_id = c.id
                        order by m.created_at desc, m.id desc limit 1),
      'members', (select coalesce(jsonb_agg(private.pj(cm.user_id) || jsonb_build_object(
                          'request_state', cm.request_state, 'last_read_at', cm.last_read_at,
                          'public_key', uk.public_key, 'key_updated_at', uk.created_at,
                          'i_blocked', exists (select 1 from public.blocks b where b.blocker_id = me.user_id and b.blocked_id = cm.user_id),
                          'blocked', private.is_blocked_pair(me.user_id, cm.user_id))), '[]'::jsonb)
                    from public.conversation_members cm
                    left join public.user_keys uk on uk.user_id = cm.user_id
                   where cm.conversation_id = c.id and cm.user_id <> me.user_id)
    ) as x
      from public.conversation_members me
      join public.conversations c on c.id = me.conversation_id
     where me.user_id = (select auth.uid())
       and me.request_state <> 'declined'
       and (_conversation is null or c.id = _conversation)
       and (_conversation is not null or exists (select 1 from public.messages m where m.conversation_id = c.id))
  ) s;
$$;
revoke execute on function public.get_inbox(uuid) from public, anon;
grant execute on function public.get_inbox(uuid) to authenticated;

-- ───────────────────────── typing indicator (Realtime broadcast, no table) ─────────────────────────
-- Private broadcast channels named dm:<conversation_id>. Realtime Authorization evaluates these policies
-- on join, so only members of the conversation can listen or send. Nothing is stored.
create or replace function private.dm_topic_member(_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(_topic ~ '^dm:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false)
     and exists (select 1 from public.conversation_members cm
                  where cm.conversation_id = (case when _topic ~ '^dm:[0-9a-f-]{36}$' then substr(_topic, 4)::uuid end)
                    and cm.user_id = (select auth.uid())
                    and cm.request_state <> 'declined');
$$;
revoke execute on function private.dm_topic_member(text) from public, anon;
grant execute on function private.dm_topic_member(text) to authenticated;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    drop policy if exists "dm broadcast: members receive" on realtime.messages;
    create policy "dm broadcast: members receive" on realtime.messages for select to authenticated
      using (realtime.messages.extension = 'broadcast' and private.dm_topic_member((select realtime.topic())));
    drop policy if exists "dm broadcast: members send" on realtime.messages;
    create policy "dm broadcast: members send" on realtime.messages for insert to authenticated
      with check (realtime.messages.extension = 'broadcast' and private.dm_topic_member((select realtime.topic())));
  end if;
end $$;
