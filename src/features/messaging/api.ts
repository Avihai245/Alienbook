"use client";
// Data access for end-to-end encrypted chat. Every call is limited by RLS / SECURITY DEFINER RPCs on
// the server; this module only ever sends public keys and ciphertext.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { InboxConversation, MessageReaction, MessageRow } from "./types";

export { startConversation, respondMessageRequest, markConversationRead, setBlock, reportContent, search, getFollowList } from "@/lib/api";

const MESSAGE_COLS = "id, conversation_id, sender_id, ciphertext, nonce, media_path, media_nonce, media_type, created_at";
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
export async function fetchKeys(userIds: string[]): Promise<Record<string, string>> {
  if (!userIds.length) return {};
  const { data, error } = await supabase().from("user_keys").select("user_id, public_key").in("user_id", userIds);
  if (error) throw toAppError(error);
  return Object.fromEntries((data ?? []).map((r) => [r.user_id as string, r.public_key as string]));
}

/** Public feature flag (app_settings.is_public). Defaults to off when missing or unreadable. */
export async function featureEnabled(key: string): Promise<boolean> {
  const { data, error } = await supabase().from("app_settings").select("value").eq("key", key).maybeSingle();
  if (error || !data) return false;
  return data.value === true || data.value === "true";
}
