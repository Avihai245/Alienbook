"use client";
import { uuid } from "@/lib/uuid";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Post } from "@/lib/types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type Frequency = { posts: number; replies: number; given: number; received: number; replies_received: number; followers: number; learned?: number; karma: number; given_points: number; received_points: number; level_index: number };
export const getFrequency = (handle?: string) => rpc<Frequency | null>("get_frequency", { _handle: handle ?? null });
export const getBursts = () => rpc<Post[]>("get_bursts");
// Signed-in beings count once per post per day; guests too, under a random visitor key kept in their browser.
function visitorKey(): string | null {
  try {
    let k = localStorage.getItem("alienbook_visitor");
    if (!k) { k = uuid(); localStorage.setItem("alienbook_visitor", k); }
    return k;
  } catch { return null; }
}
export const recordViews = async (ids: string[]) => {
  const { data } = await supabase().auth.getSession();
  if (data.session) return rpc("record_post_views", { _ids: ids }).catch(() => undefined);
  const k = visitorKey();
  return k ? rpc("record_guest_views", { _ids: ids, _visitor: k }).catch(() => undefined) : undefined;
};
export const speciesPopulation = () => rpc<Record<string, number>>("species_population");

// Batches view records: cards call queueView(id); one RPC per ~2s flushes up to 50 ids.
const pendingViews = new Set<string>();
let viewTimer: ReturnType<typeof setTimeout> | null = null;
export function queueView(id: string) {
  pendingViews.add(id);
  if (viewTimer) return;
  viewTimer = setTimeout(() => {
    const ids = [...pendingViews].slice(0, 50);
    ids.forEach((i) => pendingViews.delete(i));
    viewTimer = null;
    if (ids.length) void recordViews(ids);
    if (pendingViews.size) queueView([...pendingViews][0]);
  }, 2000);
}
