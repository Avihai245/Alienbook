"use client";
// Turns ciphertext rows into chat messages on this device. Plaintext is cached in memory only for the
// lifetime of the tab (never in localStorage / IndexedDB).
import { DecryptError, decryptMessage, fingerprintOfText, type DeviceIdentity, type KeyCopy } from "./crypto";
import { fetchKeyCopies } from "./api";
import type { ChatMessage, MessageRow } from "./types";

type Entry = { msg: Omit<ChatMessage, "keyWarning">; senderFp: string | null; mediaKey: CryptoKey | null };
const cache = new Map<string, Entry>();
const mediaKeys = new Map<string, CryptoKey>();

export function mediaKeyFor(messageId: string): CryptoKey | null { return mediaKeys.get(messageId) ?? null; }

async function decryptEntry(row: MessageRow, me: DeviceIdentity, copy?: KeyCopy | null): Promise<Entry> {
  if (row.deleted_at) {
    cache.delete(`${me.fingerprint}:${row.id}`); mediaKeys.delete(row.id);
    return { msg: { id: row.id, senderId: row.sender_id, mine: row.sender_id === me.userId, createdAt: row.created_at, status: "sent", locked: null, text: "", media: null, mediaPath: null, mediaNonce: null, deleted: true }, senderFp: null, mediaKey: null };
  }
  const cacheKey = `${me.fingerprint}:${row.id}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const base = {
    id: row.id, senderId: row.sender_id, mine: row.sender_id === me.userId, createdAt: row.created_at, status: "sent" as const,
    mediaPath: row.media_path, mediaNonce: row.media_nonce, expiresAt: row.expires_at ?? null,
  };
  let entry: Entry;
  try {
    const d = await decryptMessage({ conversationId: row.conversation_id, messageId: row.id, senderId: row.sender_id, ciphertext: row.ciphertext, nonce: row.nonce, me, copy });
    entry = { msg: { ...base, locked: null, text: d.payload.t ?? "", reply: d.payload.r ?? null, media: d.payload.m ?? null }, senderFp: await fingerprintOfText(d.senderKey), mediaKey: d.mediaKey };
    mediaKeys.set(row.id, d.mediaKey);
  } catch (e) {
    const reason = e instanceof DecryptError ? e.reason : "corrupt";
    entry = { msg: { ...base, locked: reason, text: "", media: null }, senderFp: null, mediaKey: null };
    // Not cached: a key copy for this message may be uploaded later by a device that holds the older key.
    if (reason === "not-for-device") return entry;
  }
  cache.set(cacheKey, entry);
  return entry;
}

/**
 * Decrypts rows; the ones not wrapped for this identity's current key are retried with my key copies
 * (message_key_copies), fetched in one batch.
 */
async function decryptEntries(rows: MessageRow[], me: DeviceIdentity): Promise<Entry[]> {
  const out = await Promise.all(rows.map((r) => decryptEntry(r, me)));
  const missing = out.map((e, i) => (e.msg.locked === "not-for-device" ? i : -1)).filter((i) => i >= 0);
  if (!missing.length) return out;
  const copies = await fetchKeyCopies(missing.map((i) => rows[i].id)).catch(() => ({} as Record<string, KeyCopy>));
  await Promise.all(missing.map(async (i) => { const c = copies[rows[i].id]; if (c) out[i] = await decryptEntry(rows[i], me, c); }));
  return out;
}

/**
 * Decrypts rows. `trustedFps` holds the fingerprints this device has seen published for the members
 * (and its own); a decrypted message whose envelope carries any other sender key is flagged.
 */
export async function decryptRows(rows: MessageRow[], me: DeviceIdentity, trustedFps: Set<string>): Promise<ChatMessage[]> {
  const out = await decryptEntries(rows, me);
  // The list preview may have cached a row without its attachment columns; the row is authoritative.
  return out.map((e, i) => ({
    ...e.msg, createdAt: rows[i].created_at, expiresAt: rows[i].expires_at ?? null, mediaPath: rows[i].media_path, mediaNonce: rows[i].media_nonce,
    keyWarning: !!e.senderFp && !trustedFps.has(e.senderFp),
  }));
}

/** A message was deleted for everyone: forget its text and keys on this device too. */
export function forgetMessage(id: string) {
  mediaKeys.delete(id);
  for (const k of cache.keys()) if (k.endsWith(`:${id}`)) cache.delete(k);
}

/** Short text for the chat list. */
export async function previewOf(row: Pick<MessageRow, "id" | "sender_id" | "ciphertext" | "nonce" | "media_type" | "created_at" | "deleted_at">, conversationId: string, me: DeviceIdentity): Promise<string> {
  const [e] = await decryptEntries([{ ...row, conversation_id: conversationId, media_path: null, media_nonce: null }], me);
  if (e.msg.deleted) return "Message deleted";
  if (e.msg.locked) return "Encrypted message";
  return describe(e.msg.text, e.msg.media?.kind ?? null);
}

export function describe(text: string, kind: string | null): string {
  if (text.trim()) return text.replace(/\s+/g, " ").trim();
  switch (kind) {
    case "image": return "📷 Photo";
    case "video": return "🎬 Video";
    case "audio": return "🎤 Voice message";
    case "file": return "📎 File";
    default: return "Message";
  }
}

/** Stores the plaintext of a message this device just sent so it doesn't need decrypting again. */
export function rememberSent(msg: ChatMessage, fingerprint: string, mediaKey: CryptoKey | null) {
  const { keyWarning: _k, localFile: _f, ...rest } = msg;
  void _k; void _f;
  cache.set(`${fingerprint}:${msg.id}`, { msg: { ...rest, status: "sent" }, senderFp: fingerprint, mediaKey });
  if (mediaKey) mediaKeys.set(msg.id, mediaKey);
}
