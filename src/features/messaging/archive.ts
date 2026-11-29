"use client";
// Key copies for older history (table message_key_copies, see crypto.ts "Key copies").
//
// A device can end up holding a former identity key next to the current one: it kept a key made before
// backups existed and then upgraded, or the key was reset on another device and this one restored the
// new identity from the backup. Messages from that earlier period are wrapped for the former key only,
// so no other device could open them. This job walks my conversations once per identity and re-wraps
// those message keys for the current identity; every device that restores the backup can then read them.
// Only wrapped keys are uploaded (AES-GCM under a key derived from the identity private key).
import { makeKeyCopy, type KeyCopy } from "./crypto";
import { fetchKeyCopies, fetchMessages, getInbox, saveKeyCopies } from "./api";
import { patchDeviceKey, type StoredIdentity } from "./keystore";

const PAGE = 100;
const running = new Set<string>();

/** Returns the number of copies uploaded. Safe to call often: it does nothing once this identity is done. */
export async function archiveOlderKeys(me: StoredIdentity, isCancelled: () => boolean = () => false): Promise<number> {
  if (!me.previous?.length || me.archivedFor === me.fingerprint) return 0;
  const job = `${me.userId}:${me.fingerprint}`;
  if (running.has(job)) return 0;
  running.add(job);
  let made = 0;
  try {
    const mine = `"u":"${me.userId}","f":"${me.fingerprint}"`;
    for (const conv of await getInbox()) {
      let before: { created_at: string; id: string } | null = null;
      for (;;) {
        if (isCancelled()) return made;
        const rows = await fetchMessages(conv.id, before, PAGE);
        // Rows already wrapped for the current key need nothing (cheap check before any crypto).
        const older = rows.filter((r) => r.ciphertext?.startsWith("ab1:") && !r.ciphertext.includes(mine));
        if (older.length) {
          const have = await fetchKeyCopies(older.map((r) => r.id));
          const out: { message_id: string; copy: KeyCopy }[] = [];
          for (const r of older) {
            try {
              const copy = await makeKeyCopy({ conversationId: r.conversation_id, messageId: r.id, senderId: r.sender_id, ciphertext: r.ciphertext, nonce: r.nonce, me, copy: have[r.id] ?? null });
              if (copy) out.push({ message_id: r.id, copy });
            } catch { /* this device cannot open it either: nothing to copy */ }
          }
          await saveKeyCopies(me.userId, out);
          made += out.length;
        }
        if (rows.length < PAGE) break;
        before = { created_at: rows[rows.length - 1].created_at, id: rows[rows.length - 1].id };
      }
    }
    await patchDeviceKey(me.userId, me.fingerprint, { archivedFor: me.fingerprint });
    return made;
  } finally {
    running.delete(job);
  }
}
