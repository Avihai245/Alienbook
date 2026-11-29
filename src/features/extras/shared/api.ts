"use client";
// Data access shared by the extras features. Every write goes through a SECURITY DEFINER RPC or an RLS-checked
// table; nothing here grants currency, badges or premium state from the client.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type FeatureFlag = "features.ads" | "features.ali" | "features.dating" | "features.games";

/** Public feature flag from app_settings (is_public rows are readable by anyone). `null` while loading. */
export function useFeatureFlag(key: FeatureFlag, fallback: boolean): boolean | null {
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    supabase().from("app_settings").select("value").eq("key", key).maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error || !data) { setV(fallback); return; }
        const raw = (data as { value: unknown }).value;
        setV(raw === true || raw === "true");
      });
    return () => { alive = false; };
  }, [key, fallback]);
  return v;
}

/** Small async-state helper: { data, error, loading, reload }. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => { if (alive) setState({ data, error: null, loading: false }); },
      (e) => { if (alive) setState({ data: null, error: toAppError(e).message, loading: false }); },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export function errMessage(e: unknown) { return toAppError(e).message; }
