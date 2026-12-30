"use client";
// Data access for end-to-end encrypted chat. Every call is limited by RLS / SECURITY DEFINER RPCs on
// the server; this module only ever sends public keys and ciphertext.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { BackupMethod, KdfParams, SealedBackup } from "./backup";
import type { KeyCopy } from "./crypto";
import type { Channel, ChannelPost, ChatEvent, InboxConversation, MessageReaction, MessageRow, Trust } from "./types";

export { startConversation, respondMessageRequest, markConversationRead, setBlock, reportContent, search, getFollowList } from "@/lib/api";

const MESSAGE_COLS = "id, conversation_id, sender_id, ciphertext, nonce, media_path, media_nonce, media_type, created_at, deleted_at, expires_at";
export const PAGE_SIZE = 50;
const BUCKET = "chat-media";

export async function getInbox(conversationId?: string): Promise<InboxConversation[]> {
  const { data, error } = await supabase().rpc("get_inbox", { _conversation: conversationId ?? null });
  if (error) throw toAppError(error);
  return (data ?? []) as InboxConversation[];
}

/** Newest-first page of a conversation. Keyset on (created_at, id) so ties never skip rows. */
export async function fetchMessages(conversationId: string, before?: { created_at: string; id: string } | null, limit = PAGE_SIZE): Promise<MessageRow[]> {
  let q = supabase().from("messages").select(MESSAGE_COLS).eq("conversation_id", conversationId);
  if (before) q = q.or(`created_at.lt."${before.created_at}",and(created_at.eq."${before.created_at}",id.lt.${before.id})`);
  const { data, error } = await q.order("created_at", { ascending: false }).order("id", { ascending: false }).limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as MessageRow[];
}

/** One message by id (RLS: members only). null when it is gone or not visible to me. */
export async function fetchMessage(id: string): Promise<MessageRow | null> {
  const { data, error } = await supabase().from("messages").select(MESSAGE_COLS).eq("id", id).maybeSingle();
  if (error) throw toAppError(error);
  return (data as MessageRow | null) ?? null;
}

export async function insertMessage(row: Omit<MessageRow, "created_at">): Promise<MessageRow> {
  const { data, error } = await supabase().from("messages").insert(row).select(MESSAGE_COLS).single();
  if (error) throw toAppError(error);
  return data as MessageRow;
}

export const mediaPathFor = (conversationId: string, userId: string, messageId: string) => `${conversationId}/${userId}/${messageId}.bin`;

/** Uploads an already-encrypted blob. The server sees only opaque bytes (application/octet-stream). */
export async function uploadEncrypted(path: string, data: Uint8Array<ArrayBuffer>): Promise<void> {
  const { error } = await supabase().storage.from(BUCKET).upload(path, new Blob([data], { type: "application/octet-stream" }),
    { contentType: "application/octet-stream", upsert: false, cacheControl: "31536000" });
  if (error) throw toAppError({ code: "22023", message: /exceeded|too large|size/i.test(error.message) ? "That file is too large to send." : "Upload failed. Please try again." });
}
export async function downloadEncrypted(path: string): Promise<ArrayBuffer> {
  const { data, error } = await supabase().storage.from(BUCKET).download(path);
  if (error || !data) throw toAppError(error ?? { message: "download failed" });
  return data.arrayBuffer();
}
export async function removeUpload(path: string): Promise<void> {
  await supabase().storage.from(BUCKET).remove([path]).catch(() => undefined);
}

export async function fetchReactions(messageIds: string[]): Promise<MessageReaction[]> {
  if (!messageIds.length) return [];
  const { data, error } = await supabase().from("message_reactions").select("id, message_id, user_id, emoji").in("message_id", messageIds);
  if (error) throw toAppError(error);
  return (data ?? []) as MessageReaction[];
}
export async function addReaction(conversationId: string, messageId: string, userId: string, emoji: string): Promise<MessageReaction> {
  const { data, error } = await supabase().from("message_reactions")
    .insert({ conversation_id: conversationId, message_id: messageId, user_id: userId, emoji }).select("id, message_id, user_id, emoji").single();
  if (error) throw toAppError(error);
  return data as MessageReaction;
}
export async function removeReaction(id: string): Promise<void> {
  const { error } = await supabase().from("message_reactions").delete().eq("id", id);
  if (error) throw toAppError(error);
}

export async function fetchPublishedKey(userId: string): Promise<string | null> {
  const { data, error } = await supabase().from("user_keys").select("public_key").eq("user_id", userId).maybeSingle();
  if (error) throw toAppError(error);
  return (data?.public_key as string | undefined) ?? null;
}
export async function publishKey(userId: string, publicKey: string): Promise<void> {
  const { error } = await supabase().from("user_keys").upsert({ user_id: userId, public_key: publicKey }, { onConflict: "user_id" });
  if (error) throw toAppError(error);
}
/** First key of a being: never overwrites a key another device published a moment earlier. Returns the key now published. */
export async function publishKeyIfAbsent(userId: string, publicKey: string): Promise<string | null> {
  const { error } = await supabase().from("user_keys").upsert({ user_id: userId, public_key: publicKey }, { onConflict: "user_id", ignoreDuplicates: true });
  if (error) throw toAppError(error);
  return fetchPublishedKey(userId);
}
export async function fetchKeys(userIds: string[]): Promise<Record<string, string>> {
  if (!userIds.length) return {};
  const { data, error } = await supabase().from("user_keys").select("user_id, public_key").in("user_id", userIds);
  if (error) throw toAppError(error);
  return Object.fromEntries((data ?? []).map((r) => [r.user_id as string, r.public_key as string]));
}

// ── Key backup (scheme "abk1"). The server stores an opaque blob; see backup.ts and migration 20261130000600. ──
export type BackupSlot = { method: BackupMethod; version: number; kdf: KdfParams; key_fingerprint: string; updated_at: string };

/** My backup slots: metadata only (the blob itself is released by fetchBackup). */
export async function fetchBackupSlots(userId: string): Promise<BackupSlot[]> {
  const { data, error } = await supabase().from("key_backups").select("method, version, kdf, key_fingerprint, updated_at").eq("user_id", userId);
  if (error) throw toAppError(error);
  return (data ?? []) as BackupSlot[];
}
export async function putBackup(b: SealedBackup): Promise<void> {
  const { error } = await supabase().rpc("key_backup_put", {
    _method: b.method, _version: b.version, _kdf: b.kdf, _auth: b.auth, _ciphertext: b.ciphertext, _key_fingerprint: b.key_fingerprint,
  });
  if (error) throw toAppError(error);
}
export type FetchedBackup = { version: number; kdf: KdfParams; key_fingerprint: string; ciphertext: string };
/** null when the proof token is wrong (the server counts the attempt). Throws a rate_limited AppError when attempts ran out. */
export async function fetchBackup(method: BackupMethod, auth: string): Promise<FetchedBackup | null> {
  const { data, error } = await supabase().rpc("key_backup_fetch", { _method: method, _auth: auth });
  if (error) throw toAppError(error);
  const r = data as ({ ok: boolean } & Partial<FetchedBackup>) | null;
  if (!r?.ok || typeof r.ciphertext !== "string" || !r.kdf || typeof r.key_fingerprint !== "string") return null;
  return { version: Number(r.version), kdf: r.kdf, key_fingerprint: r.key_fingerprint, ciphertext: r.ciphertext };
}
export async function removeBackup(method?: BackupMethod): Promise<void> {
  const { error } = await supabase().rpc("key_backup_remove", { _method: method ?? null });
  if (error) throw toAppError(error);
}

// ── Message key copies (older messages re-wrapped for my current identity key). ──
export async function fetchKeyCopies(messageIds: string[]): Promise<Record<string, KeyCopy>> {
  const out: Record<string, KeyCopy> = {};
  for (let i = 0; i < messageIds.length; i += 100) {
    const { data, error } = await supabase().from("message_key_copies").select("message_id, wrapped, key_fingerprint").in("message_id", messageIds.slice(i, i + 100));
    if (error) throw toAppError(error);
    for (const r of data ?? []) out[r.message_id as string] = { wrapped: r.wrapped as string, key_fingerprint: r.key_fingerprint as string };
  }
  return out;
}
export async function saveKeyCopies(userId: string, rows: { message_id: string; copy: KeyCopy }[]): Promise<void> {
  if (!rows.length) return;
  const { error } = await supabase().from("message_key_copies")
    .upsert(rows.map((r) => ({ user_id: userId, message_id: r.message_id, wrapped: r.copy.wrapped, key_fingerprint: r.copy.key_fingerprint })), { onConflict: "user_id,message_id" });
  if (error) throw toAppError(error);
}

const call = async <T,>(fn: string, args: Record<string, unknown> = {}): Promise<T> => {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
};

// ── Groups (end-to-end encrypted like direct messages: every message is wrapped for each member). ──
export const createGroup = (title: string, members: string[]) => call<{ id: string; skipped: string[] }>("create_group", { _title: title, _members: members });
export const addGroupMembers = (id: string, members: string[]) => call<{ skipped: string[] }>("add_group_members", { _conversation: id, _members: members });
export const removeGroupMember = (id: string, user: string) => call<null>("remove_group_member", { _conversation: id, _user: user });
export const setGroupAdmin = (id: string, user: string, on: boolean) => call<null>("set_group_admin", { _conversation: id, _user: user, _on: on });
export const renameGroup = (id: string, title: string) => call<null>("rename_group", { _conversation: id, _title: title });
export const fetchLog = (id: string) => call<ChatEvent[]>("conversation_log", { _conversation: id });
export const setMessageTimer = (id: string, seconds: number) => call<null>("set_message_timer", { _conversation: id, _seconds: seconds });
export const deleteForEveryone = (messageId: string) => call<null>("delete_message", { _message: messageId });
export const fetchTrust = (user: string) => call<Trust | null>("chat_trust", { _user: user });
export async function setChatMuted(conversationId: string, userId: string, muted: boolean): Promise<void> {
  const { error } = await supabase().from("conversation_members").update({ muted }).eq("conversation_id", conversationId).eq("user_id", userId);
  if (error) throw toAppError(error);
}

// ── Broadcast channels (public, not end-to-end encrypted). ──
export const myChannels = () => call<Channel[]>("my_channels");
export const getChannel = (slug: string) => call<Channel | null>("get_channel", { _slug: slug });
export const discoverChannels = (q: string) => call<Channel[]>("discover_channels", { _q: q });
export const channelPosts = (id: string, before?: string) => call<ChannelPost[]>("channel_posts", { _channel: id, _before: before ?? null });
export const createChannel = (name: string, slug: string, about: string) => call<Channel>("create_channel", { _name: name, _slug: slug, _about: about });
export const followChannel = (id: string, on: boolean) => call<null>("follow_channel", { _channel: id, _on: on });
export const channelSeen = (id: string) => call<null>("channel_seen", { _channel: id });
export const muteChannel = (id: string, on: boolean) => call<null>("mute_channel", { _channel: id, _on: on });
export const postToChannel = (id: string, body: string, imageUrl: string | null) => call<ChannelPost>("post_to_channel", { _channel: id, _body: body, _image_url: imageUrl });
export const deleteChannelPost = (id: string) => call<null>("delete_channel_post", { _post: id });
export const closeChannel = (id: string) => call<null>("close_channel", { _channel: id });

/** Public feature flag (app_settings.is_public). Defaults to off when missing or unreadable. */
export async function featureEnabled(key: string): Promise<boolean> {
  const { data, error } = await supabase().from("app_settings").select("value").eq("key", key).maybeSingle();
  if (error || !data) return false;
  return data.value === true || data.value === "true";
}
