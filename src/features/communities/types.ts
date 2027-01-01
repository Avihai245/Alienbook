import type { Post, Profile } from "@/lib/types";

export type Visibility = "public" | "restricted" | "private";
export type Role = "member" | "mod" | "owner";
export type CoverPreset = "aurora" | "nebula" | "grid" | "waves" | "sunrise" | "void";

type CommunityBase = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  topic: string | null;
  /** One of features/subjects. Null for communities made before subjects. */
  subject?: string | null;
  visibility: Visibility;
  cover_url: string | null;
  avatar_url: string | null;
  cover_preset: CoverPreset | null;
  accent: string | null;
  owner_id: string;
  member_count: number;
  status: "active" | "suspended" | "archived";
  created_at: string;
};

/** A row of list_communities(): counts are computed server-side from real rows. */
export type CommunityCard = CommunityBase & {
  posts_7d: number;
  joins_7d: number;
  post_count: number;
  faces: Profile[];
  viewer: { role: Role | null; requested: boolean };
};

export type Rule = { id: string; position: number; title: string; body: string | null };
export type Flair = { id: string; label: string; color: string };

export type CommunityDetail = CommunityBase & {
  owner: Profile | null;
  post_count: number | null;
  posts_7d: number | null;
  mod_count: number;
  rules: Rule[];
  flair: Flair[];
  viewer: { signed_in: boolean; role: Role | null; is_mod: boolean; readable: boolean; requested: boolean; banned: boolean };
};

export type Member = Profile & { role: Role; joined_at: string };

export type ModQueue = {
  requests: { user: Profile | null; message: string | null; created_at: string }[];
  bans: { user: Profile | null; reason: string | null; created_at: string; banned_by: string | null }[];
  removed: (Post & { moderated_at: string | null; moderation_reason: string | null })[];
};

export type CommunityTab = "trending" | "new" | "mine";
