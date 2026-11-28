"use client";
// Per-viewer chat preferences that live only on this device: muted and pinned chats, and messages
// deleted "for me". No message content is stored here.
import { useCallback, useSyncExternalStore } from "react";

type Prefs = { muted: string[]; pinned: string[]; hidden: Record<string, string[]> };
const EMPTY: Prefs = { muted: [], pinned: [], hidden: {} };
const keyFor = (uid: string) => `ab_chat_prefs_v1:${uid}`;
const cache = new Map<string, Prefs>();
const listeners = new Set<() => void>();

function read(uid: string): Prefs {
  const hit = cache.get(uid);
  if (hit) return hit;
  let v = EMPTY;
  try {
    const raw = localStorage.getItem(keyFor(uid));
    if (raw) { const p = JSON.parse(raw) as Partial<Prefs>; v = { muted: p.muted ?? [], pinned: p.pinned ?? [], hidden: p.hidden ?? {} }; }
  } catch { /* storage unavailable */ }
  cache.set(uid, v);
  return v;
}
function write(uid: string, next: Prefs) {
  cache.set(uid, next);
  try { localStorage.setItem(keyFor(uid), JSON.stringify(next)); } catch { /* quota or private mode */ }
  listeners.forEach((l) => l());
}

export function useChatPrefs(uid: string | null) {
  const prefs = useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => (uid ? read(uid) : EMPTY),
    () => EMPTY,
  );
  const toggle = useCallback((list: "muted" | "pinned", id: string) => {
    if (!uid) return;
    const p = read(uid);
    const has = p[list].includes(id);
    write(uid, { ...p, [list]: has ? p[list].filter((x) => x !== id) : [...p[list], id] });
  }, [uid]);
  const hideMessage = useCallback((conversationId: string, messageId: string) => {
    if (!uid) return;
    const p = read(uid);
    const cur = p.hidden[conversationId] ?? [];
    write(uid, { ...p, hidden: { ...p.hidden, [conversationId]: [...cur.filter((x) => x !== messageId), messageId].slice(-2000) } });
  }, [uid]);
  return { prefs, toggle, hideMessage };
}

export function isMuted(uid: string, conversationId: string) { return read(uid).muted.includes(conversationId); }
