"use client";
// Learning state for the signed-in being: streak, points today (capped at 30 by the server), total, and what they
// have finished. Reading to the end, listening and brain games earn small amounts of karma, all counted on the server.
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
    if (!s.session) { state = { ...EMPTY }; loaded = true; emit(); return; }
    const { data } = await supabase().rpc("my_learning");
    loaded = true;
    apply(data as never);
  })().catch(() => { loaded = true; state = { ...state }; emit(); });
  return loading;
}

export function useLearning(): LearningState & { loaded: boolean } {
  const snap = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => EMPTY);
  useEffect(() => { if (!loaded) void loadLearning(); }, []);
  return { ...snap, loaded };
}

export const isDone = (s: LearningState, ref: string, kind: "read" | "quiz" = "read") => s.done.has(`${ref}|${ref.startsWith("practice:") ? "practice" : kind}`);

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

/** Today's reference for a practice kind; the server uses the same UTC day. */
export const practiceRef = (kind: PracticeKind) => `practice:${kind}-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`;
export type PracticeKind = "listen" | "play";
export const practiceDone = (s: LearningState, kind: PracticeKind) => s.done.has(`${practiceRef(kind)}|practice`);
/** Seconds of real use before a listen or a brain game counts for the day (checked on the server). */
export const PRACTICE_SECONDS: Record<PracticeKind, number> = { listen: 180, play: 30 };

/** Open a practice session on the server, so its clock and not ours decides how long it lasted. Null for guests. */
export async function startPractice(kind: PracticeKind, item: string): Promise<string | null> {
  try {
    const { data: s } = await supabase().auth.getSession();
    if (!s.session) return null;
    const { data, error } = await supabase().rpc("start_practice", { _kind: kind, _item: item });
    return error ? null : (data as string);
  } catch { return null; }
}

/** Report how long a practice has run so far. The first full one each day earns karma. */
export async function logPractice(id: string, kind: PracticeKind, seconds: number) {
  try {
    const { data, error } = await supabase().rpc("log_practice", { _id: id, _seconds: Math.floor(seconds) });
    if (error) return;
    const j = data as { awarded?: number; new?: boolean; streak?: number };
    apply(j as never);
    if (j.new && (j.awarded ?? 0) > 0) toast(`+${j.awarded} karma`, `${kind === "listen" ? "Three minutes of stillness" : "Brain trained"} · ${j.streak ?? 1}-day streak`);
  } catch { /* offline: the next report catches up */ }
}

/** A Daily Signal result, saved once a day. Throws when it could not be saved. */
export async function recordSignal(day: string, rows: string) {
  const { data, error } = await supabase().rpc("save_signal", { _day: day, _rows: rows });
  if (error) throw new Error(error.message);
  const j = data as { awarded?: number; new?: boolean; streak?: number };
  apply(j as never);
  if (j.new) toast((j.awarded ?? 0) > 0 ? `+${j.awarded} karma` : "Signal saved", `${j.streak ?? 1}-day streak`);
}

export async function relatedBriefs(ref: string, n = 3): Promise<{ ref: string; kind: string; title: string; summary: string | null }[]> {
  const { data } = await supabase().rpc("related_briefs", { _ref: ref, _n: n });
  return (data ?? []) as never;
}

/** Where a brief or learning ref lives inside Alienbook. */
export function hrefFor(ref: string): string {
  const [kind, a, b] = ref.split(":");
  if (kind === "practice") return a?.startsWith("signal") ? "/signal" : a?.startsWith("play") ? "/games" : "/sound";
  if (kind === "wire") return `/wire/${a}`;
  if (kind === "archive") return `/atlas/archive/${a}`;
  if (kind === "timeline") return `/atlas/timeline/${a}`;
  if (kind === "atlas") return `/atlas/${a}`;
  if (kind === "lesson") return `/channels/${a}/${encodeURIComponent(b ?? "")}`;
  return "/learn";
}
