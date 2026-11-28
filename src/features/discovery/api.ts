"use client";
// Data access for the discovery / settings / safety screens. Shared RPC wrappers live in @/lib/api;
// these cover the extra reads this slice needs (tribe browsing, newest communities, own reports).
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import type { Community, Page, Post, Profile } from "@/lib/types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type TribeCursor = { before?: string; before_id?: string } | null;

/** Active beings of one species who allow being found in search (server enforces privacy + blocks). */
export const discoverBeings = (species: string, limit = 30, offset = 0) =>
  rpc<Profile[]>("discover_beings", { _species: species, _limit: limit, _offset: offset });

/** Top-level transmissions by beings of one species, newest first (RLS decides visibility). */
export const getTribeFeed = (species: string, cursor: TribeCursor, limit = 30) =>
  rpc<Page<Post>>("get_tribe_feed", { _species: species, _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null, _limit: limit });

export type CommunityCard = Pick<Community, "id" | "slug" | "name" | "description" | "topic" | "visibility" | "accent" | "avatar_url" | "cover_url" | "member_count" | "created_at">;
const COMMUNITY_COLS = "id, slug, name, description, topic, visibility, accent, avatar_url, cover_url, member_count, created_at";

/** Newest active communities that are listed publicly (private communities are never advertised). */
export async function newestCommunities(limit = 6): Promise<CommunityCard[]> {
  const { data, error } = await supabase().from("communities").select(COMMUNITY_COLS)
    .eq("status", "active").neq("visibility", "private").order("created_at", { ascending: false }).limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as CommunityCard[];
}

/** Communities by size, for the Communities tab when nothing is searched. */
export async function listCommunities(limit = 30): Promise<CommunityCard[]> {
  const { data, error } = await supabase().from("communities").select(COMMUNITY_COLS)
    .eq("status", "active").neq("visibility", "private").order("member_count", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as CommunityCard[];
}

export type MyReport = {
  id: string; target_type: string; target_id: string; reason: string; details: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed"; created_at: string; resolved_at: string | null; resolution: string | null;
};

/** Reports the signed-in being filed (RLS: reporter sees own rows only). */
export async function myReports(limit = 50): Promise<MyReport[]> {
  const { data, error } = await supabase().from("reports")
    .select("id, target_type, target_id, reason, details, status, created_at, resolved_at, resolution")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as MyReport[];
}

export type MyAppeal = { id: string; target_type: string; target_id: string; message: string; status: "open" | "upheld" | "overturned"; decision_note: string | null; created_at: string; decided_at: string | null };

/** Appeals the signed-in being submitted (RLS: own rows only). */
export async function myAppeals(limit = 50): Promise<MyAppeal[]> {
  const { data, error } = await supabase().from("moderation_appeals")
    .select("id, target_type, target_id, message, status, decision_note, created_at, decided_at")
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as MyAppeal[];
}

export type FollowState = "following" | "requested" | "none";

/** The caller's follow state towards each id (own follows / own pending requests are RLS-readable). */
export async function myFollowStates(me: string, ids: string[]): Promise<Record<string, FollowState>> {
  const out: Record<string, FollowState> = {};
  const uniq = [...new Set(ids)].filter((x) => x && x !== me).slice(0, 200);
  if (!uniq.length) return out;
  const [f, r] = await Promise.all([
    supabase().from("follows").select("following_id").eq("follower_id", me).in("following_id", uniq),
    supabase().from("follow_requests").select("target_id").eq("requester_id", me).in("target_id", uniq),
  ]);
  if (f.error) throw toAppError(f.error);
  for (const id of uniq) out[id] = "none";
  for (const row of (r.data ?? []) as { target_id: string }[]) out[row.target_id] = "requested";
  for (const row of (f.data ?? []) as { following_id: string }[]) out[row.following_id] = "following";
  return out;
}

/** How many transmissions the being saved to their Codex (own reactions are RLS-readable). */
export async function countBookmarks(me: string): Promise<number> {
  const { count, error } = await supabase().from("reactions").select("transmission_id", { count: "exact", head: true }).eq("user_id", me).eq("type", "codex");
  if (error) throw toAppError(error);
  return count ?? 0;
}

/** Removes every Codex save of the signed-in being (RLS: own rows only; counters are kept by trigger). */
export async function clearBookmarks(me: string): Promise<void> {
  const { error } = await supabase().from("reactions").delete().eq("user_id", me).eq("type", "codex");
  if (error) throw toAppError(error);
}
