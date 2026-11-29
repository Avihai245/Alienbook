"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Post, Profile } from "@/lib/types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type StoryViewer = Profile & { viewed_at: string };
export type StoryViewersPage = { count: number; items: StoryViewer[]; next: { before: string; before_id: string } | null };
export type ArchiveCursor = { before: string; before_id: string } | null;

/** Live bursts for the rail: own first, then followed beings, then recent public ones. */
export const getBursts = () => rpc<Post[]>("get_bursts");
/** Records that the signed-in being saw a burst (idempotent; never for the author or an unseeable burst). */
export const recordStoryView = (id: string) => rpc<{ recorded: boolean; first?: boolean }>("record_story_view", { _tid: id });
/** Who saw my burst. Author only. */
export const getStoryViewers = (id: string, cursor?: StoryViewersPage["next"]) =>
  rpc<StoryViewersPage>("get_story_viewers", { _tid: id, _limit: 50, _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null });
/** My bursts, live and expired (the archive). */
export const getMyBursts = (cursor?: ArchiveCursor) =>
  rpc<{ items: Post[]; next: ArchiveCursor }>("get_my_bursts", { _limit: 30, _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null });

// One request per burst per page load, however many surfaces show it (rail viewer, feed card, post page).
const sent = new Set<string>();
export function markStorySeen(id: string): Promise<boolean> {
  if (sent.has(id)) return Promise.resolve(false);
  sent.add(id);
  return recordStoryView(id).then((r) => {
    if (r.recorded) window.dispatchEvent(new CustomEvent("ab:story-seen", { detail: id }));
    return r.recorded;
  }).catch(() => { sent.delete(id); return false; });
}
export function onStorySeen(fn: (id: string) => void) {
  const h = (e: Event) => fn((e as CustomEvent<string>).detail);
  window.addEventListener("ab:story-seen", h);
  return () => window.removeEventListener("ab:story-seen", h);
}

export const isVideo = (u: string) => /\.(mp4|webm|mov)(\?|$)/i.test(u);
