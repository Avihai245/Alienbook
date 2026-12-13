"use client";
// A shared pool of finished briefs (with their quick checks) for knowledge cards in the feed and in Beams.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export type Knowledge = {
  ref: string; kind: "wire" | "archive" | "timeline"; title: string; summary: string | null;
  key_points: string[] | null; quiz: { q: string; options: string[]; answer: number; why: string }[] | null;
};

let pool: Knowledge[] | null = null;
let pending: Promise<Knowledge[]> | null = null;

async function load(): Promise<Knowledge[]> {
  const [w, a] = await Promise.all([
    supabase().from("briefs").select("ref,kind,title,summary,key_points,quiz").eq("kind", "wire").order("updated_at", { ascending: false }).limit(60),
    supabase().from("briefs").select("ref,kind,title,summary,key_points,quiz").in("kind", ["archive", "timeline"]).limit(80),
  ]);
  const all = [...((w.data ?? []) as Knowledge[]), ...((a.data ?? []) as Knowledge[])].filter((k) => k.summary && k.quiz?.length);
  // Interleave news with the Record so the stream alternates fresh and timeless.
  const news = all.filter((k) => k.kind === "wire"), rec = shuffle(all.filter((k) => k.kind !== "wire"));
  const out: Knowledge[] = [];
  for (let i = 0; i < Math.max(news.length, rec.length); i++) { if (news[i]) out.push(news[i]); if (rec[i]) out.push(rec[i]); }
  return out;
}

function shuffle<T>(xs: T[]): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function useKnowledge(): Knowledge[] {
  const [k, setK] = useState<Knowledge[]>(pool ?? []);
  useEffect(() => {
    if (pool) return;
    let on = true;
    pending ??= load().then((x) => (pool = x)).catch(() => (pool = []));
    pending.then((x) => on && setK(x));
    return () => { on = false; };
  }, []);
  return k;
}

export const KIND_LABEL: Record<string, string> = { wire: "On the Wire", archive: "From the Archive", timeline: "From the Record" };
