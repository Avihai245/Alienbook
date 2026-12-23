"use client";
// Today's three-part plan, shared by Home (the Today card) and /learn: the newest Wire story not yet read, one entry
// from the Record (rotating by day), and the next lesson on the paths. Done marks come from the server's learning log.
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Newspaper, Orbit } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { isDone, useLearning } from "./learning";
import { PATHS, dayIndex } from "./paths";

type Pick = { ref: string; title: string; summary: string | null };
export type QuestItem = { icon: typeof Newspaper; label: string; ref: string; title: string; summary: string | null };

export function useTodayQuest() {
  const l = useLearning();
  const [wire, setWire] = useState<Pick[] | null>(null);
  const [atlas, setAtlas] = useState<Pick[] | null>(null);
  useEffect(() => {
    let on = true;
    (async () => {
      const [w, a] = await Promise.all([
        supabase().from("briefs").select("ref,title,summary").eq("kind", "wire").eq("status", "done").order("created_at", { ascending: false }).limit(40),
        supabase().from("briefs").select("ref,title,summary").in("kind", ["archive", "timeline"]).eq("status", "done").order("ref").limit(80),
      ]);
      if (!on) return;
      setWire((w.data ?? []) as Pick[]);
      setAtlas((a.data ?? []) as Pick[]);
    })().catch(() => { if (on) { setWire([]); setAtlas([]); } });
    return () => { on = false; };
  }, []);

  const quest = useMemo(() => {
    const d = dayIndex();
    const unread = (xs: Pick[] | null) => (xs ?? []).filter((x) => !isDone(l, x.ref));
    const w = unread(wire)[0] ?? (wire ?? [])[0];
    const atl = unread(atlas);
    const a = atl.length ? atl[d % atl.length] : (atlas ?? [])[d % Math.max(1, (atlas ?? []).length)];
    const steps = PATHS.flatMap((p) => p.steps.filter((s) => s.ref.startsWith("lesson:")));
    const nextLesson = steps.find((s) => !isDone(l, s.ref)) ?? steps[d % steps.length];
    return [
      w ? { icon: Newspaper, label: "Today on the Wire", ref: w.ref, title: w.title, summary: w.summary } : null,
      a ? { icon: Orbit, label: "From the Record", ref: a.ref, title: a.title, summary: a.summary } : null,
      nextLesson ? { icon: BookOpen, label: "Your next lesson", ref: nextLesson.ref, title: nextLesson.title, summary: null } : null,
    ].filter(Boolean) as QuestItem[];
  }, [wire, atlas, l]);
  const done = quest.filter((q) => isDone(l, q.ref)).length;
  return { quest, done, loading: wire === null, learning: l };
}
