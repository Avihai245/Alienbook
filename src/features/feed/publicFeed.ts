"use client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";

/** Payload the database broadcasts for each new top-level, public, visible transmission. */
export type NewPublicPost = { id: string; author_id: string };

// One shared subscription to the public broadcast topic. supabase-js returns the same channel
// instance for the same topic, so components must not each subscribe and remove it themselves:
// one component's cleanup would silently close the channel for the others.
const TOPIC = "feed:public";
const listeners = new Set<(p: NewPublicPost) => void>();
let channel: RealtimeChannel | null = null;
let closing: Promise<unknown> | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;

function open() {
  if (channel || listeners.size === 0) return;
  // A channel that is still leaving would be handed back by supabase().channel(); wait for it to go.
  if (closing) { void closing.then(open); return; }
  channel = supabase().channel(TOPIC)
    .on("broadcast", { event: "new_post" }, ({ payload }) => {
      const p = payload as Partial<NewPublicPost> | null | undefined;
      if (!p || typeof p.id !== "string" || typeof p.author_id !== "string") return;
      const post = { id: p.id, author_id: p.author_id };
      listeners.forEach((fn) => fn(post));
    })
    .subscribe();
}

function close() {
  closeTimer = null;
  if (listeners.size > 0 || !channel) return;
  const ch = channel;
  channel = null;
  closing = supabase().removeChannel(ch).catch(() => undefined).finally(() => { closing = null; });
}

/** Calls `fn` for every new public transmission. Returns an unsubscribe function. */
export function onNewPublicPost(fn: (p: NewPublicPost) => void) {
  listeners.add(fn);
  if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
  open();
  return () => {
    listeners.delete(fn);
    // Short grace period so a remount (route change, React strict mode) reuses the open channel.
    if (listeners.size === 0 && !closeTimer) closeTimer = setTimeout(close, 1500);
  };
}
