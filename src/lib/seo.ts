import "server-only";
import { anonServerClient } from "@/lib/supabase/server";
import type { Post, ProfileView } from "@/lib/types";

/** Public data only: the anon client sees exactly what a signed-out visitor may see. */
export async function publicThread(id: string): Promise<Post | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_thread", { _id: id });
  return (data as { post: Post | null } | null)?.post ?? null;
}
/** A post with what it answers and its first replies, as a signed-out visitor sees them. Null for anything not public. */
export async function publicDiscussion(id: string): Promise<{ post: Post; ancestors: Post[]; replies: Post[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const [t, r] = await Promise.all([sb.rpc("get_thread", { _id: id }), sb.rpc("get_post_replies", { _parent: id, _sort: "top", _offset: 0, _hidden: false })]);
  const thread = t.data as { post: Post | null; ancestors: Post[] } | null, post = thread?.post;
  if (!thread || !post || post.visibility !== "public" || post.author?.is_protected) return null;
  return { post, ancestors: thread.ancestors ?? [], replies: (r.data as { items?: Post[] } | null)?.items ?? [] };
}
/** An official page's own post stays out of search engines, until people have turned it into a discussion. */
export const worthFinding = (p: Post) => !p.author?.is_demo || (!!p.title && p.counts.replies > 0);
export async function publicProfile(handle: string): Promise<ProfileView | null> {
  if (!/^[A-Za-z0-9_]{1,30}$/.test(handle)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_profile", { _handle: handle });
  return (data as ProfileView | null) ?? null;
}
/** The first page of For you as a signed-out reader sees it, rendered into Home's HTML (never an empty page). */
export async function publicFeed(limit = 12): Promise<Post[]> {
  const sb = anonServerClient(); if (!sb) return [];
  const { data } = await sb.rpc("get_feed", { _kind: "best", _limit: limit, _before: null, _before_id: null, _offset: 0, _tag: null, _target: null });
  return ((data as { items?: Post[] } | null)?.items ?? []).slice(0, limit);
}
export function excerpt(s: string, n = 160) { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; }

export type PublicCommunity = { slug: string; name: string; description: string | null; visibility: string; status: string; cover_url: string | null };
export async function publicCommunity(slug: string): Promise<PublicCommunity | null> {
  if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(slug)) return null;
  const sb = anonServerClient(); if (!sb) return null;
  const { data } = await sb.rpc("get_community", { _slug: slug });
  return (data as PublicCommunity | null) ?? null;
}
