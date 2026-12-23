// Briefs: Alienbook's own write-ups of stories, records and lessons (public.briefs, written by brief-writer).
import { supabase } from "@/lib/supabase/client";

export type Brief = {
  ref: string;
  kind: "wire" | "archive" | "timeline" | "lesson";
  title: string;
  summary: string | null;
  body: string | null;
  key_points: string[] | null;
  question: string | null;
  sources: { title: string; url: string }[] | null;
  source_name: string | null;
  source_url: string | null;
  updated_at: string;
  quiz: { q: string; options: string[]; answer: number; why: string }[] | null;
};

export const BRIEF_COLS = "ref,kind,title,summary,body,key_points,question,sources,source_name,source_url,updated_at,quiz";
const COLS = BRIEF_COLS;

export async function fetchBrief(ref: string): Promise<Brief | null> {
  const { data } = await supabase().from("briefs").select(COLS).eq("ref", ref).maybeSingle();
  return (data as Brief) ?? null;
}

export async function fetchBriefSummaries(refs: string[]): Promise<Record<string, string>> {
  if (!refs.length) return {};
  const { data } = await supabase().from("briefs").select("ref,summary").in("ref", refs);
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as { ref: string; summary: string | null }[]) if (r.summary) out[r.ref] = r.summary;
  return out;
}

export { slugify, timelineSlug } from "./slug";

export { blocks, hostOf } from "./text";
