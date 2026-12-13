"use client";
// Learning state for the signed-in being: streak, points today (capped at 30 by the server), total, and what they
// have finished. Reading to the end and quizzes earn small amounts of karma through public.record_learning.
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase/client";
import { toast } from "@/components/ui/toast";

export type LearningState = { streak: number; today: number; total: number; done: Set<string> };
const EMPTY: LearningState = { streak: 0, today: 0, total: 0, done: new Set() };
export const DAILY_CAP = 30;

let state: LearningState = EMPTY;
let loaded = false;
let loading: Promise<void> | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function apply(j: { streak?: number; today?: number; total?: number; done?: string[] } | null) {
  if (!j) return;
  state = { streak: j.streak ?? 0, today: j.today ?? 0, total: j.total ?? 0, done: new Set(j.done ?? []) };
  emit();
}

export async function loadLearning(force = false) {
  if (loading && !force) return loading;
  loading = (async () => {
    const { data: s } = await supabase().auth.getSession();
    if (!s.session) { state = EMPTY; loaded = true; emit(); return; }
    const { data } = await supabase().rpc("my_learning");
    loaded = true;
    apply(data as never);
  })().catch(() => { loaded = true; });
  return loading;
}

export function useLearning(): LearningState & { loaded: boolean } {
  const snap = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => EMPTY);
  useEffect(() => { if (!loaded) void loadLearning(); }, []);
  return { ...snap, loaded };
}

export const isDone = (s: LearningState, ref: string, kind: "read" | "quiz" = "read") => s.done.has(`${ref}|${kind}`);

/** Record a finished read or a quiz score; shows the karma earned. Silently does nothing for guests. */
export async function recordLearning(ref: string, kind: "read" | "quiz", score?: number) {
  if (state.done.has(`${ref}|${kind}`)) return;
  const { data: s } = await supabase().auth.getSession();
  if (!s.session) return;
  const { data, error } = await supabase().rpc("record_learning", { _ref: ref, _kind: kind, _score: score ?? null });
  if (error) return;
  const j = data as { awarded?: number; new?: boolean; streak?: number; today?: number; total?: number; done?: string[] };
  apply(j);
  if (j.new && (j.awarded ?? 0) > 0) toast(`+${j.awarded} karma`, kind === "quiz" ? `${score}/3 right · ${j.streak ?? 1}-day streak` : `Read to the end · ${j.streak ?? 1}-day streak`);
  else if (j.new && (j.today ?? 0) >= DAILY_CAP) toast("Today's learning karma is full", "Keep exploring; tomorrow it counts again.");
}

export async function relatedBriefs(ref: string, n = 3): Promise<{ ref: string; kind: string; title: string; summary: string | null }[]> {
  const { data } = await supabase().rpc("related_briefs", { _ref: ref, _n: n });
  return (data ?? []) as never;
}

/** Where a brief or learning ref lives inside Alienbook. */
export function hrefFor(ref: string): string {
  const [kind, a, b] = ref.split(":");
  if (kind === "wire") return `/wire/${a}`;
  if (kind === "archive") return `/atlas/archive/${a}`;
  if (kind === "timeline") return `/atlas/timeline/${a}`;
  if (kind === "atlas") return `/atlas/${a}`;
  if (kind === "lesson") return `/channels/${a}/${encodeURIComponent(b ?? "")}`;
  return "/learn";
}
