"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getFeed, getThread, type FeedCursor } from "@/lib/api";
import { toAppError, type AppError } from "@/lib/errors";
import { onPostCreated, onPostRemoved } from "@/features/posts/events";
import type { FeedKind, Post } from "@/lib/types";

/**
 * Cursor-paginated feed with de-duplication. New posts created in this tab are prepended;
 * nothing ever re-fetches the whole list after a reaction or follow.
 */
export function useFeed(kind: FeedKind, opts: { tag?: string; target?: string; enabled?: boolean; initial?: Post[] } = {}) {
  const { tag, target, enabled = true } = opts;
  const [items, setItems] = useState<Post[]>(opts.initial ?? []);
  const [cursor, setCursor] = useState<FeedCursor>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(enabled && !opts.initial?.length);
  const [error, setError] = useState<AppError | null>(null);
  const [privateTab, setPrivateTab] = useState(false);
  const seen = useRef(new Set<string>());
  const gen = useRef(0);
  const inflight = useRef(false);

  const load = useCallback(async (reset = false) => {
    if (!enabled || inflight.current) return;
    if (!reset && done) return;
    inflight.current = true;
    const myGen = reset ? ++gen.current : gen.current;
    setLoading(true); setError(null);
    try {
      const page = await getFeed(kind, reset ? null : cursor, { tag, target });
      if (myGen !== gen.current) return;
      if (reset) seen.current = new Set();
      const fresh = page.items.filter((p) => { const k = p.id + (p.reposted_by?.handle ?? ""); if (seen.current.has(k)) return false; seen.current.add(k); return true; });
      setItems((prev) => (reset ? fresh : [...prev, ...fresh]));
      setCursor(page.next as FeedCursor);
      setDone(!page.next);
      setPrivateTab(!!page.private);
    } catch (e) {
      if (myGen === gen.current) setError(toAppError(e));
    } finally {
      inflight.current = false;
      if (myGen === gen.current) setLoading(false);
    }
  }, [kind, tag, target, cursor, done, enabled]);

  // Reset only when the feed identity changes (loadReset changes with the cursor and would loop).
  // Switching feeds clears the list; the page the server sent stays on screen until the fresh one arrives (no blank
  // flash while sign-in loads).
  const shown = useRef(opts.initial?.length ? `${kind}|${tag ?? ""}|${target ?? ""}` : "");
  useEffect(() => {
    const id = `${kind}|${tag ?? ""}|${target ?? ""}`;
    if (shown.current !== id) setItems([]);
    shown.current = id;
    setCursor(null); setDone(false); inflight.current = false; void loadReset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, tag, target, enabled]);
  const loadReset = useCallback(() => load(true), [load]);

  useEffect(() => onPostRemoved((id) => setItems((xs) => xs.filter((p) => p.id !== id))), []);
  useEffect(() => onPostCreated(async ({ id, parentId }) => {
    if (parentId || !["latest", "following", "best", "foryou", "profile_posts", "community"].includes(kind)) return;
    try { const t = await getThread(id); if (t.post) { seen.current.add(t.post.id); setItems((xs) => [t.post as Post, ...xs.filter((p) => p.id !== id)]); } } catch { /* ignore */ }
  }), [kind]);

  return { items, setItems, loading, error, done, privateTab, loadMore: () => load(false), reload: () => load(true) };
}

/** Calls `onHit` when the sentinel scrolls into view (infinite scroll). */
export function useSentinel(onHit: () => void, active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) onHit(); }, { rootMargin: "800px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [onHit, active]);
  return ref;
}
