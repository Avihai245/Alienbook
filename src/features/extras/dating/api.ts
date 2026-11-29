"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { rpc } from "@/features/extras/shared/api";
import type { Profile } from "@/lib/types";

export type Identity = "woman" | "man" | "nonbinary";
export type ShowMe = "women" | "men" | "everyone";
export type Intent = "relationship" | "connection" | "friends" | "casual" | "any";
export type DatingProfile = {
  user_id: string; identity: Identity; show_me: ShowMe; intent: Intent; age: number | null; city: string | null; bio: string;
  interests: string[]; prompt_q: string | null; prompt_a: string | null; age_confirmed_18: boolean; visible: boolean; created_at: string; updated_at: string;
};
export type DatingCard = {
  user_id: string; being: Profile; identity: Identity; intent: Intent; age: number | null; city: string | null; bio: string; interests: string[];
  prompt_q: string | null; prompt_a: string | null; joined_at: string; shared_interests: string[]; likes_me: boolean;
  matched_at?: string; conversation_id?: string | null;
};
export type DatingSummary = { enabled: boolean; profile: DatingProfile | null; likes_me: number; matches: number; likes_today: number; likes_per_day: number };

export const datingSummary = () => rpc<DatingSummary | null>("dating_summary");
export const datingDeck = (intent?: Intent | null, species?: string | null) => rpc<DatingCard[]>("dating_deck", { _limit: 30, _intent: intent ?? null, _species: species ?? null });
export const datingLike = (id: string) => rpc<{ matched: boolean; conversation_id: string | null; being: Profile | null }>("dating_like", { _target: id });
export const datingPass = (id: string) => rpc<{ ok: boolean }>("dating_pass", { _target: id });
export const datingUndo = (id: string) => rpc<{ ok: boolean }>("dating_undo", { _target: id });
export const datingUnmatch = (id: string) => rpc<{ ok: boolean }>("dating_unmatch", { _target: id });
export const datingMatches = () => rpc<DatingCard[]>("dating_matches");

export type DatingDraft = Pick<DatingProfile, "identity" | "show_me" | "intent" | "age" | "city" | "bio" | "interests" | "prompt_q" | "prompt_a"> & { age_confirmed_18: boolean };

/** Opt in / edit (RLS: own row only; the server stamps user_id and timestamps and rejects demo beings). */
export async function saveDatingProfile(userId: string, d: DatingDraft, existing: boolean) {
  const { age_confirmed_18, ...rest } = d;
  const q = existing
    ? supabase().from("dating_profiles").update(rest).eq("user_id", userId)
    : supabase().from("dating_profiles").insert({ user_id: userId, ...rest, age_confirmed_18 });
  const { error } = await q;
  if (error) throw toAppError(error);
}
export async function setDatingVisible(userId: string, visible: boolean) {
  const { error } = await supabase().from("dating_profiles").update({ visible }).eq("user_id", userId);
  if (error) throw toAppError(error);
}
export async function leaveSoulMatch(userId: string) {
  const { error } = await supabase().from("dating_profiles").delete().eq("user_id", userId);
  if (error) throw toAppError(error);
}

// Design constants (ab-newworld.js L176-181)
export const INTENTS: [Intent, string][] = [["relationship", "Relationship"], ["connection", "Soul connection"], ["friends", "Friends first"], ["casual", "Casual"], ["any", "Open to anything"]];
export const INTERESTS = ["Meditation", "Sound healing", "Astrology", "Dreamwork", "Breathwork", "Sacred geometry", "Hiking", "Cooking", "Music", "Reading", "Yoga", "Stargazing", "Travel", "Art", "Dance", "Journaling", "Nature", "Tarot", "Cold plunge", "Gardening"];
export const PROMPTS = ["My ideal Sunday is…", "I feel most alive when…", "The way to my heart is…", "A frequency I'm chasing…", "Two truths and a dream…", "I'm looking for someone who…", "My most unusual belief is…", "Together we could…"];
export const IDENTITIES: [Identity, string][] = [["woman", "Woman"], ["man", "Man"], ["nonbinary", "Non-binary"]];
export const SHOW_ME: [ShowMe, string][] = [["women", "Women"], ["men", "Men"], ["everyone", "Everyone"]];
