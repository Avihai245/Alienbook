"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { toAppError, type AppError } from "@/lib/errors";

type Cursor = Record<string, string | number> | null;

/**
 * Cursor pagination for any `{ items, next }` reader. Results are de-duplicated by id and a reset
 * (new `key`) discards responses from older requests.
 */
export function usePaged<T extends { id: string }>(fetcher: ((cursor: Cursor) => Promise<{ items: T[]; next: Cursor }>) | null, key: string) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<Cursor>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const gen = useRef(0);
  const busy = useRef(false);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  const load = useCallback(async (reset: boolean, from: Cursor) => {
    const f = fetchRef.current;
    if (!f || (busy.current && !reset)) return;
    busy.current = true;
    const my = reset ? ++gen.current : gen.current;
    setLoading(true); setError(null);
    try {
      const page = await f(reset ? null : from);
      if (my !== gen.current) return;
      setItems((prev) => {
        const base = reset ? [] : prev;
        const seen = new Set(base.map((x) => x.id));
        return [...base, ...page.items.filter((x) => !seen.has(x.id))];
      });
      setCursor(page.next ?? null);
      setDone(!page.next);
    } catch (e) {
      if (my === gen.current) setError(toAppError(e));
    } finally {
      if (my === gen.current) { busy.current = false; setLoading(false); }
    }
  }, []);

  useEffect(() => {
    setItems([]); setCursor(null); setDone(false); busy.current = false;
    if (fetchRef.current) void load(true, null); else { gen.current++; setLoading(false); }
  }, [key, load]);

  const loadMore = useCallback(() => { if (!done) void load(false, cursor); }, [done, cursor, load]);
  const reload = useCallback(() => load(true, null), [load]);
  return { items, setItems, loading, error, done, loadMore, reload };
}
