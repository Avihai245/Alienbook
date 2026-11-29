"use client";
// "History": transmissions this browser opened recently. Kept ON THIS DEVICE ONLY (localStorage),
// separately per signed-in account, never sent to the server. Max 100 entries, newest first.
import { useCallback, useEffect, useState } from "react";
import type { Post } from "@/lib/types";

const MAX = 100;
const EVT = "ab:history";
export type HistoryEntry = { id: string; at: string; post: Post };

/** The signed-in user id from the persisted Supabase session (sync; no network). */
export function currentUid(): string {
  try {
    const raw = localStorage.getItem("alienbook-auth");
    const id = raw ? (JSON.parse(raw) as { user?: { id?: string } })?.user?.id : undefined;
    return id ?? "guest";
  } catch { return "guest"; }
}
const keyFor = (uid?: string | null) => `ab_history:${uid || currentUid()}`;

export function readHistory(uid?: string | null): HistoryEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(uid)) || "[]");
    return Array.isArray(v) ? v.filter((e) => e && typeof e.id === "string" && e.post) : [];
  } catch { return []; }
}
function write(list: HistoryEntry[], uid?: string | null) {
  try { localStorage.setItem(keyFor(uid), JSON.stringify(list.slice(0, MAX))); } catch { /* quota or private mode */ }
  window.dispatchEvent(new CustomEvent(EVT));
}

/**
 * Record that this device opened a transmission. Call it from the post detail screen (and when a card
 * is opened). Deleted or removed posts are not recorded. Safe to call repeatedly: the entry moves to the top.
 */
export function recordHistory(post: Post, uid?: string | null) {
  if (typeof window === "undefined" || !post?.id || post.deleted || post.moderation_state === "removed") return;
  const snap: Post = { ...post, quote: post.quote && "unavailable" in post.quote ? post.quote : post.quote ? { ...post.quote, quote: undefined } : undefined };
  write([{ id: post.id, at: new Date().toISOString(), post: snap }, ...readHistory(uid).filter((e) => e.id !== post.id)], uid);
}
export function removeHistory(id: string, uid?: string | null) { write(readHistory(uid).filter((e) => e.id !== id), uid); }
export function clearHistory(uid?: string | null) { try { localStorage.removeItem(keyFor(uid)); } catch { /* ignore */ } window.dispatchEvent(new CustomEvent(EVT)); }

/** Live view of this device's history for the given account (re-reads on changes in any tab). */
export function useHistory(uid: string | null | undefined, ready: boolean) {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  const reload = useCallback(() => setItems(readHistory(uid ?? "guest")), [uid]);
  useEffect(() => {
    if (!ready) return;
    reload();
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key.startsWith("ab_history:")) reload(); };
    window.addEventListener(EVT, reload);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVT, reload); window.removeEventListener("storage", onStorage); };
  }, [reload, ready]);
  return { items, reload };
}
