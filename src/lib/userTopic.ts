"use client";
// One private Realtime Broadcast channel per signed-in being: topic `user:<uid>`.
//
// The database broadcasts to it from a trigger (private.broadcast_new_message, migration 000810):
// every member of a conversation, including the sender's other devices, gets
//   event "message", payload { conversation_id, message_id, sender_id }
// The realtime.messages policy only lets a being join its own `user:<uid>` topic, and the payload
// carries ids only (no ciphertext); listeners fetch the row through RLS if they need it.
//
// This replaces unfiltered postgres_changes streams on `messages`, which made Realtime run an RLS
// check for every online client on every message. AuthProvider (unread badge) and the inbox share
// the one channel through this hub, so a tab holds a single subscription however many screens listen.
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

export type UserMessageEvent = { conversation_id: string; message_id: string; sender_id: string };

export type UserTopicHandlers = {
  /** A message was posted in one of my conversations (by anyone, me included). */
  onMessage?: (event: UserMessageEvent) => void;
  /** Something else about my chats changed (a member, a deleted message, a channel post): fetch the lists again. */
  onRefresh?: () => void;
  /** The channel (re)joined: fetch state that may have changed while it was not connected. */
  onSubscribed?: () => void;
};

type Hub = {
  uid: string;
  handlers: Set<UserTopicHandlers>;
  channel: RealtimeChannel | null;
  subscribed: boolean;
  closed: boolean;
  releaseTimer: ReturnType<typeof setTimeout> | null;
};

/** Short grace period before an unused channel is closed, so remounts (route changes, Strict Mode) reuse it. */
const RELEASE_MS = 1500;
let hub: Hub | null = null;
// realtime-js returns the existing channel for a topic until its leave completes, so a new channel
// for the same topic waits for the previous one to be fully removed.
let closing: Promise<unknown> = Promise.resolve();

export function parseUserMessageEvent(payload: unknown): UserMessageEvent | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  const ok = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 64;
  return ok(p.conversation_id) && ok(p.message_id) && ok(p.sender_id)
    ? { conversation_id: p.conversation_id, message_id: p.message_id, sender_id: p.sender_id }
    : null;
}

function start(h: Hub) {
  const sb = supabase();
  closing
    // Private topics are authorised with the session JWT; make sure the socket carries the current one.
    .then(() => sb.realtime.setAuth())
    .catch(() => undefined)
    .then(() => {
      if (h.closed) return;
      const ch = sb.channel(`user:${h.uid}`, { config: { private: true } });
      h.channel = ch;
      ch.on("broadcast", { event: "message" }, ({ payload }) => {
        const e = parseUserMessageEvent(payload);
        if (e) h.handlers.forEach((x) => x.onMessage?.(e));
      }).on("broadcast", { event: "refresh" }, () => h.handlers.forEach((x) => x.onRefresh?.()))
        .subscribe((status) => {
        const was = h.subscribed;
        h.subscribed = status === "SUBSCRIBED";
        if (h.subscribed && !was && !h.closed) h.handlers.forEach((x) => x.onSubscribed?.());
      });
    });
}

function stop(h: Hub) {
  h.closed = true;
  if (h.releaseTimer) clearTimeout(h.releaseTimer);
  h.handlers.clear();
  const ch = h.channel;
  h.channel = null;
  if (ch) closing = Promise.all([closing, supabase().removeChannel(ch).catch(() => undefined)]);
  if (hub === h) hub = null;
}

/** Close the channel now (sign-out): no grace period, every listener is dropped. */
export function closeUserTopic() {
  if (hub) stop(hub);
}

/**
 * Listen to `user:<uid>`. Returns the unsubscribe function. The channel opens on the first listener
 * and closes shortly after the last one leaves (or at once when another being signs in).
 */
export function subscribeUserTopic(uid: string, handlers: UserTopicHandlers): () => void {
  if (hub && hub.uid !== uid) stop(hub);
  if (!hub) {
    hub = { uid, handlers: new Set(), channel: null, subscribed: false, closed: false, releaseTimer: null };
    start(hub);
  }
  const h = hub;
  if (h.releaseTimer) { clearTimeout(h.releaseTimer); h.releaseTimer = null; }
  // A copy, so the same handlers object can be added twice and removed independently.
  const entry: UserTopicHandlers = { ...handlers };
  h.handlers.add(entry);
  return () => {
    h.handlers.delete(entry);
    if (h.closed || h.handlers.size > 0) return;
    if (h.releaseTimer) clearTimeout(h.releaseTimer);
    h.releaseTimer = setTimeout(() => { if (!h.closed && h.handlers.size === 0) stop(h); }, RELEASE_MS);
  };
}
