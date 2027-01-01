"use client";
// Data access for communities. Every permission is enforced in the database (RLS, triggers and the
// SECURITY DEFINER RPCs in 20261129000720_communities_academy.sql); these are thin typed wrappers.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { communityManage, createTransmission } from "@/lib/api";
import type { Post } from "@/lib/types";
import type { CommunityCard, CommunityDetail, CommunityTab, CoverPreset, Member, ModQueue, Visibility } from "./types";

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export const listCommunities = (tab: CommunityTab, opts: { q?: string; subject?: string | null; offset?: number; limit?: number } = {}) =>
  rpc<{ items: CommunityCard[]; next: number | null; topics: string[] }>("list_communities", {
    _tab: tab, _q: opts.q?.trim() || null, _topic: null, _limit: opts.limit ?? 24, _offset: opts.offset ?? 0, _subject: opts.subject ?? null,
  });
export const getCommunity = (slug: string) => rpc<CommunityDetail | null>("get_community", { _slug: slug });
export const getMembers = (id: string, offset = 0, limit = 30) =>
  rpc<{ items: Member[]; next: number | null; private?: boolean }>("community_members_page", { _community: id, _offset: offset, _limit: limit });
export const getPinned = (id: string) => rpc<Post[]>("community_pinned", { _community: id });
export const getModQueue = (id: string) => rpc<ModQueue>("community_mod_queue", { _community: id });

export type ManageAction = "approve" | "reject" | "promote" | "demote" | "kick" | "ban" | "unban" | "remove_post" | "restore_post" | "pin_post" | "unpin_post" | "transfer";
export const manage = (id: string, action: ManageAction, args: { user?: string; transmission?: string; reason?: string } = {}) =>
  communityManage(id, action, args);

/** Where an archived community's posts and members went (communities.merged_into), or null. Never throws. */
export async function mergedIntoSlug(id: string): Promise<string | null> {
  const from = await supabase().from("communities").select("merged_into").eq("id", id).maybeSingle();
  const to = (from.data as { merged_into?: string | null } | null)?.merged_into;
  if (from.error || !to) return null;
  const { data } = await supabase().from("communities").select("slug").eq("id", to).eq("status", "active").maybeSingle();
  return (data as { slug: string } | null)?.slug ?? null;
}

export async function isSlugTaken(slug: string): Promise<boolean> {
  const { data, error } = await supabase().from("communities").select("id").eq("slug", slug).limit(1);
  if (error) throw toAppError(error);
  return !!data?.length;
}

export type NewCommunity = {
  slug: string; name: string; description: string | null; topic: string | null; subject: string | null; visibility: Visibility;
  accent: string; cover_preset: CoverPreset | null; cover_url: string | null; avatar_url: string | null;
};
export async function createCommunity(ownerId: string, c: NewCommunity): Promise<{ id: string; slug: string }> {
  const { data, error } = await supabase().from("communities").insert({ ...c, owner_id: ownerId }).select("id, slug").single();
  if (error) {
    if (error.code === "23505") throw toAppError({ code: "23505", message: "That address is taken. Try another." });
    throw toAppError(error);
  }
  return data as { id: string; slug: string };
}

export type CommunityPatch = Partial<Pick<NewCommunity, "name" | "description" | "topic" | "subject" | "visibility" | "accent" | "cover_preset" | "cover_url" | "avatar_url">>;
export async function updateCommunity(id: string, patch: CommunityPatch) {
  const { error } = await supabase().from("communities").update(patch).eq("id", id);
  if (error) throw toAppError(error);
}
export async function deleteCommunity(id: string) {
  const { error, count } = await supabase().from("communities").delete({ count: "exact" }).eq("id", id);
  if (error) throw toAppError(error);
  if (!count) throw toAppError({ code: "42501", message: "Only the owner can delete this community." });
}

// Rules and flair: moderators write them directly; RLS ("Mods manage rules/flair") is the control.
export async function addRule(communityId: string, title: string, body: string | null, position: number) {
  const { error } = await supabase().from("community_rules").insert({ community_id: communityId, title: title.trim(), body: body?.trim() || null, position });
  if (error) throw toAppError(error);
}
export async function updateRule(id: string, patch: { title?: string; body?: string | null; position?: number }) {
  const { error } = await supabase().from("community_rules").update(patch).eq("id", id);
  if (error) throw toAppError(error);
}
export async function deleteRule(id: string) {
  const { error } = await supabase().from("community_rules").delete().eq("id", id);
  if (error) throw toAppError(error);
}
export async function addFlair(communityId: string, label: string, color: string) {
  const { error } = await supabase().from("community_flair").insert({ community_id: communityId, label: label.trim(), color });
  if (error) throw toAppError(error);
}
export async function deleteFlair(id: string) {
  const { error } = await supabase().from("community_flair").delete().eq("id", id);
  if (error) throw toAppError(error);
}

/** The welcome message becomes the community's first post and is pinned (a real post, not a fake box). */
export async function postWelcome(authorId: string, communityId: string, text: string) {
  const { id } = await createTransmission(authorId, { content: text, community_id: communityId, visibility: "public" });
  await manage(communityId, "pin_post", { transmission: id });
  return id;
}
