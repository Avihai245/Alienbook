"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AppError } from "@/lib/errors";
import { subscribeUserTopic } from "@/lib/userTopic";
import { fetchMessage, getInbox } from "./api";
import type { InboxConversation, MessageRow } from "./types";

// New messages arrive as ids on my private `user:<uid>` broadcast topic (shared with the unread badge).
// Each one is fetched once through RLS, then fanned out to the list and to the open thread.
type Listener = (row: MessageRow) => void;
const listeners = new Set<Listener>();
export function onMessageInsert(l: Listener) { listeners.add(l); return () => { listeners.delete(l); }; }

/** The connection came back or the tab is looked at again: the open thread fetches what it missed meanwhile. */
const syncers = new Set<() => void>();
export function onResync(l: () => void) { syncers.add(l); return () => { syncers.delete(l); }; }
const resync = () => syncers.forEach((l) => l());

export function useInbox(uid: string, openId: string | null) {
  const [convs, setConvs] = useState<InboxConversation[] | null>(null);
  const [extra, setExtra] = useState<Record<string, InboxConversation | null>>({});
  const [error, setError] = useState<AppError | null>(null);
  const openRef = useRef(openId);
  openRef.current = openId;
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try { setConvs(await getInbox()); setError(null); }
    catch (e) { setError(e as AppError); }
  }, []);
  const scheduleReload = useCallback(() => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(() => { void load(); }, 250);
  }, [load]);

  /** Fetch one conversation (e.g. an empty chat just started) that the list doesn't include. */
  const refreshOne = useCallback(async (id: string) => {
    try {
      const [c] = await getInbox(id);
      setExtra((x) => ({ ...x, [id]: c ?? null }));
      if (c) setConvs((list) => list && list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? c : x)) : list);
      return c ?? null;
    } catch (e) {
      setExtra((x) => ({ ...x, [id]: x[id] ?? null }));
      throw e;
    }
  }, []);

  useEffect(() => {
    void load();
    let alive = true;
    const apply = (row: MessageRow) => {
      listeners.forEach((l) => l(row));
      setConvs((prev) => {
        if (!prev) return prev;
        const i = prev.findIndex((c) => c.id === row.conversation_id);
        if (i < 0) { scheduleReload(); return prev; }
        const c = prev[i];
        // Fetches can finish out of order, and a message is only counted once.
        if (c.last_message?.id === row.id || (c.last_message && c.last_message.created_at > row.created_at)) return prev;
        const incoming = row.sender_id !== uid && row.conversation_id !== openRef.current;
        const next: InboxConversation = {
          ...c, last_message_at: row.created_at, unread: c.unread + (incoming ? 1 : 0),
          last_message: { id: row.id, sender_id: row.sender_id, ciphertext: row.ciphertext, nonce: row.nonce, media_type: row.media_type, created_at: row.created_at, deleted_at: row.deleted_at },
        };
        return [next, ...prev.slice(0, i), ...prev.slice(i + 1)];
      });
    };
    const off = subscribeUserTopic(uid, {
      onSubscribed: () => { void load(); resync(); },
      onRefresh: scheduleReload,
      onMessage: (e) => {
        fetchMessage(e.message_id)
          .then((row) => { if (!alive) return; if (row) apply(row); else scheduleReload(); })
          .catch(() => { if (alive) scheduleReload(); });
      },
    });
    const onFocus = () => { void load(); resync(); };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      alive = false;
      off();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    };
  }, [uid, load, scheduleReload]);

  const patch = useCallback((id: string, p: Partial<InboxConversation>) => {
    setConvs((list) => list?.map((c) => (c.id === id ? { ...c, ...p } : c)) ?? list);
    setExtra((x) => (x[id] ? { ...x, [id]: { ...x[id]!, ...p } } : x));
  }, []);
  const remove = useCallback((id: string) => {
    setConvs((list) => list?.filter((c) => c.id !== id) ?? list);
    setExtra((x) => ({ ...x, [id]: null }));
  }, []);

  const find = useCallback((id: string | null): InboxConversation | null | undefined => {
    if (!id) return null;
    const inList = convs?.find((c) => c.id === id);
    if (inList) return inList;
    return id in extra ? extra[id] : undefined; // undefined = not looked up yet
  }, [convs, extra]);

  return { convs, error, load, refreshOne, patch, remove, find };
}
