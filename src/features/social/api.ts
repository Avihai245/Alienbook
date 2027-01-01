"use client";
// Data access for the social core (20261229180000_social_core.sql). Every rule is enforced in the database.
import { supabase } from "@/lib/supabase/client";
import { toAppError, type AppError } from "@/lib/errors";
import { getFeed, getReplies } from "@/lib/api";
import type { FrequencyTag, Page, Post, Profile, ReplyScope, Visibility } from "@/lib/types";
import type { SearchQuery } from "./searchQuery";

type Cursor = Record<string, string | number> | null;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}
/** The database does not have this function yet (the site was deployed before its migration). */
const missing = (e: unknown) => (e as AppError)?.code === "PGRST202";

// ── publishing ───────────────────────────────────────────────────────
export type ThreadPart = { id: string; content: string; media_urls?: string[]; media_alt?: string[]; link_url?: string | null };
export type PublishOptions = {
  frequency_tag?: FrequencyTag; visibility?: Visibility; community_id?: string | null; quote_of?: string | null; is_burst?: boolean;
  poll_options?: string[] | null; poll_closes_at?: string | null; reply_scope?: ReplyScope; flair_id?: string | null;
  /** A discussion in a community only. It cannot be changed later. */
  title?: string | null;
};
/** One post or a thread, all or nothing. Sending the same ids again never publishes twice. */
export const publishPosts = (posts: ThreadPart[], opts: PublishOptions) => rpc<{ id: string; ids: string[] }>("publish_posts", { _posts: posts, _opts: opts });
export const setReplyScope = (id: string, scope: ReplyScope) => rpc<{ reply_scope: ReplyScope }>("set_reply_scope", { _id: id, _scope: scope });

// ── the post page ────────────────────────────────────────────────────
export type PostContext = { quotes: number; hidden_replies: number; can_reply: boolean; root_author_id: string | null; thread: Post[] };
export const getPostContext = (id: string) => rpc<PostContext | null>("get_post_context", { _id: id });

export type ReplySort = "top" | "new" | "old";
export async function getSortedReplies(parent: string, sort: ReplySort, cursor: Cursor, hidden = false): Promise<Page<Post>> {
  // A cursor with "after" came from the fallback below: keep using it for the next page.
  if (!cursor || "offset" in cursor) {
    try { return await rpc<Page<Post>>("get_post_replies", { _parent: parent, _sort: sort, _offset: Number(cursor?.offset ?? 0), _hidden: hidden }); }
    catch (e) { if (!missing(e) || hidden) throw e; }
  }
  return getReplies(parent, cursor?.after as string | undefined, cursor?.after_id as string | undefined);
}
export const hideReply = (id: string, hidden: boolean) => rpc<{ hidden: boolean }>("hide_reply", { _id: id, _hidden: hidden });
export const getQuotes = (id: string, cursor: Cursor) => rpc<Page<Post>>("get_quotes", { _id: id, _offset: Number(cursor?.offset ?? 0) });
export const getRevisions = (id: string) => rpc<{ content: string; replaced_at: string }[]>("get_post_revisions", { _id: id });

// ── communities ──────────────────────────────────────────────────────
export type CommunitySort = "hot" | "new" | "top";
/** Discussions of one broad subject (features/subjects), or of every subject. */
export const subjectFeed = (subject: string | null, offset: number, limit: number) => rpc<Page<Post>>("subject_feed", { _subject: subject, _sort: "hot", _offset: offset, _limit: limit });
export type TopWindow = "day" | "week" | "month" | "year" | "all";
export async function getCommunityFeed(c: { id: string; slug: string }, sort: CommunitySort, window: TopWindow, flair: string | null, cursor: Cursor): Promise<Page<Post>> {
  if (!cursor || "offset" in cursor) {
    try { return await rpc<Page<Post>>("get_community_feed", { _community: c.id, _sort: sort, _window: window, _flair: flair, _offset: Number(cursor?.offset ?? 0) }); }
    catch (e) { if (!missing(e)) throw e; }
  }
  return getFeed("community", cursor as { before?: string; before_id?: string } | null, { target: c.slug });
}

// ── lists ────────────────────────────────────────────────────────────
export type ListSummary = { id: string; name: string; description: string | null; pinned: boolean; member_count: number; has_member: boolean };
export type ListDetail = { id: string; name: string; description: string | null; pinned: boolean; members: Profile[] };
export const myLists = (member?: string) => rpc<ListSummary[]>("my_lists", { _member: member ?? null });
export const saveList = (l: { id?: string | null; name: string; description?: string | null; pinned?: boolean }) =>
  rpc<{ id: string }>("save_list", { _id: l.id ?? null, _name: l.name, _description: l.description ?? null, _pinned: l.pinned ?? false });
export const deleteList = (id: string) => rpc("delete_list", { _id: id });
export const setListMember = (list: string, member: string, on: boolean) => rpc("set_list_member", { _list: list, _member: member, _on: on });
export const getList = (id: string) => rpc<ListDetail | null>("get_list", { _id: id });
export const getListFeed = (id: string, cursor: Cursor) => rpc<Page<Post>>("get_list_feed", { _id: id, _before: cursor?.before ?? null, _before_id: cursor?.before_id ?? null });

const LISTS_CHANGED = "ab:lists-changed";
export const emitListsChanged = () => window.dispatchEvent(new Event(LISTS_CHANGED));
export function onListsChanged(fn: () => void) { window.addEventListener(LISTS_CHANGED, fn); return () => window.removeEventListener(LISTS_CHANGED, fn); }

// ── profiles ─────────────────────────────────────────────────────────
export async function getPostAlerts(author: string): Promise<boolean> {
  const { data, error } = await supabase().from("post_alerts").select("author_id").eq("author_id", author).maybeSingle();
  if (error) throw toAppError(error);
  return !!data;
}
export const setPostAlerts = (author: string, on: boolean) => rpc<{ on: boolean }>("set_post_alerts", { _author: author, _on: on });
export const followersYouKnow = (handle: string) => rpc<{ count: number; items: Profile[] }>("followers_you_know", { _handle: handle });

// ── search ───────────────────────────────────────────────────────────
export const searchPosts = (s: SearchQuery, sort: "top" | "new", cursor: Cursor) => rpc<Page<Post>>("search_posts", {
  _q: s.text || null, _from: s.from ?? null, _since: s.since ?? null, _until: s.until ?? null, _has: s.has ?? null, _min_likes: s.minLikes ?? null,
  _sort: sort, _offset: Number(cursor?.offset ?? 0),
});
