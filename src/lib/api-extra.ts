"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Post } from "@/lib/types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type Frequency = { posts: number; replies: number; given: number; received: number; replies_received: number; followers: number; karma: number; given_points: number; received_points: number; level_index: number };
export const getFrequency = (handle?: string) => rpc<Frequency | null>("get_frequency", { _handle: handle ?? null });
export const getBursts = () => rpc<Post[]>("get_bursts");
export const recordViews = (ids: string[]) => rpc("record_post_views", { _ids: ids }).catch(() => undefined);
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
