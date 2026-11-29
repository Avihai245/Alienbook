"use client";
import { rpc } from "@/features/extras/shared/api";

type Reactions = { resonate: number; activate: number; transmit: number; codex: number };
export type TopPost = { id: string; excerpt: string; created_at: string; media: number; is_reply?: boolean; views: number; views_total?: number; reactions: number; saves: number; replies: number };
export type CreatorAnalytics = {
  days: number; since: string; generated_at: string;
  totals: { posts: number; views: number; replies: number; followers: number; following: number; reactions: Reactions };
  window: {
    posts: number; views: number; /** distinct signed-in viewers; null when the period is too large to count exactly */ reach: number | null;
    profile_visits: number; replies: number; quotes: number; new_followers: number; lost_followers: number; net_followers: number;
    reactions: Reactions; engagements: number; /** engagements ÷ views × 100; null without views */ engagement_rate: number | null;
  };
  previous: { views: number; profile_visits: number; replies: number; new_followers: number; lost_followers: number; engagements: number };
  reach_exact: boolean;
  top_basis: "views_in_period" | "published_in_period";
  series: { day: string; views: number; viewers: number; reactions: number; replies: number; new_followers: number; lost_followers: number; profile_visits: number; followers: number }[];
  top_posts: TopPost[];
};
export type PostInsights = {
  id: string; excerpt: string; created_at: string; visibility: string; is_reply: boolean; is_burst: boolean; deleted: boolean; media: number;
  views: number; viewers: number | null; reach_exact: boolean;
  reactions: Reactions & { dissonance: number; variants: { resonate: number; ignite: number; awe: number; laugh: number } };
  replies: number; quotes: number; engagements: number; engagement_rate: number | null;
  since: string; series: { day: string; views: number }[];
};

/** Aggregates for the signed-in being's own transmissions only (SECURITY DEFINER, no target parameter). */
export const creatorAnalytics = (days: number) => rpc<CreatorAnalytics>("creator_analytics", { _days: days });
/** One of the caller's own transmissions; the database refuses any other id. */
export const postInsights = (id: string) => rpc<PostInsights>("post_insights", { _id: id });
