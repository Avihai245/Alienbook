"use client";
import { rpc } from "@/features/extras/shared/api";

type Reactions = { resonate: number; activate: number; transmit: number; codex: number };
export type CreatorAnalytics = {
  days: number; since: string;
  totals: { posts: number; views: number; replies: number; followers: number; reactions: Reactions };
  window: { posts: number; views: number; replies: number; new_followers: number; reactions: Reactions };
  series: { day: string; views: number; reactions: number; new_followers: number; followers: number }[];
  top_posts: { id: string; excerpt: string; created_at: string; media: number; views: number; reactions: number; saves: number; replies: number }[];
};

/** Aggregates for the signed-in being's own transmissions only (SECURITY DEFINER, author-scoped). */
export const creatorAnalytics = (days: number) => rpc<CreatorAnalytics>("creator_analytics", { _days: days });
