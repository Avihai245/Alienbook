"use client";
// Send one text to one person without opening the chat (the share sheet). Same encryption as the chat itself. Whenever
// anything needs the person's attention first (no key on this device, the friend has no key yet, their key changed,
// the members changed), nothing is sent and the caller opens the chat instead.
import { uuid } from "@/lib/uuid";
import { startConversation } from "@/lib/api";
import { fetchPublishedKey, getInbox, insertMessage } from "./api";
import { encryptMessage, fingerprintOfText, isUsableKey } from "./crypto";
import { loadDeviceKey, notePeerKey } from "./keystore";
import { dmMembersChanged } from "./members";

export type QuickSent = { sent: true; conversationId: string } | { sent: false; conversationId: string };

export async function quickSend(me: string, other: string, text: string): Promise<QuickSent> {
  const conversationId = await startConversation(other);
  const no = { sent: false as const, conversationId };
  const [inbox, identity, published] = await Promise.all([getInbox(conversationId), loadDeviceKey(me).catch(() => null), fetchPublishedKey(me).catch(() => null)]);
  const conv = inbox.find((c) => c.id === conversationId), peer = conv?.members.find((m) => m.id === other);
  if (!conv || conv.type !== "dm" || dmMembersChanged(conv) || !peer || peer.blocked || peer.i_blocked) return no;
  if (!identity || identity.publicText !== published || !isUsableKey(peer.public_key)) return no;
  const fp = await fingerprintOfText(peer.public_key!);
  if (!fp || (await notePeerKey(me, other, fp)).changed) return no;
  const id = uuid();
  const enc = await encryptMessage({ conversationId, messageId: id, sender: identity, recipients: [{ userId: other, publicKey: peer.public_key! }], payload: { t: text.slice(0, 4000) } });
  await insertMessage({ id, conversation_id: conversationId, sender_id: me, ciphertext: enc.ciphertext, nonce: enc.nonce, media_path: null, media_nonce: null, media_type: null });
  return { sent: true, conversationId };
}
