"use client";
// The article behind each dispatch on screen. Cards that mount together share one request.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export type DispatchBrief = { ref: string; key_points: string[] | null; sources: { title: string; url: string }[] | null };

const cache = new Map<string, DispatchBrief | null>();
const waiting = new Map<string, ((b: DispatchBrief | null) => void)[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batch = new Map(waiting);
  waiting.clear();
  const { data, error } = await supabase().from("briefs").select("ref,key_points,sources").in("ref", [...batch.keys()]);
  const found = new Map(((data ?? []) as DispatchBrief[]).map((b) => [b.ref, b]));
  batch.forEach((fns, ref) => {
    const b = found.get(ref) ?? null;
    if (!error) cache.set(ref, b);   // a failed request may be tried again by the next card
    fns.forEach((fn) => fn(b));
  });
}

/** undefined while loading; null when there is no finished article to read. */
export function useDispatchBrief(ref: string): DispatchBrief | null | undefined {
  const [state, setState] = useState<{ ref: string; brief: DispatchBrief | null } | undefined>();
  useEffect(() => {
    if (cache.has(ref)) { setState({ ref, brief: cache.get(ref)! }); return; }
    let on = true;
    waiting.set(ref, [...(waiting.get(ref) ?? []), (brief) => { if (on) setState({ ref, brief }); }]);
    timer ??= setTimeout(() => void flush(), 30);
    return () => { on = false; };
  }, [ref]);
  return state?.ref === ref ? state.brief : undefined;
}
