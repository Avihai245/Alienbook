"use client";
// Today: five small things, one of each kind, shared by Home (the Today card) and /learn. A Wire story, one entry from
// the Record, the next lesson, three minutes of sound and one brain game. The picks are fixed for the day (UTC, like the
// karma day) so finishing one ticks it instead of swapping it for another. Done marks come from the server's learning log.
import { useEffect, useMemo, useState } from "react";
import { AudioLines, BookOpen, BrainCircuit, Newspaper, Orbit } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/AuthProvider";
import { trackById } from "@/features/creative/sound-engine";
import { mindGameOfDay } from "@/features/extras/games/catalog";
import { isDone, practiceRef, useLearning, type LearningState } from "./learning";
import { PATHS, dayIndex } from "./paths";
import { choose } from "./pick";

type Pick = { ref: string; title: string; summary: string | null };
export type QuestItem = { icon: typeof Newspaper; label: string; ref: string; title: string; summary: string | null; href?: string; track?: string; practice?: "listen" | "play" };
export const questDone = (l: LearningState, q: QuestItem) => isDone(l, q.ref);

const TRACKS_OF_DAY = ["heartcoh", "852", "anx", "432", "ocean", "om", "sun"];
type DayPicks = { day: string; wire?: string; atlas?: string; lesson?: string };
const today = () => new Date().toISOString().slice(0, 10);
const keyFor = (uid?: string) => `ab_today:${uid ?? "guest"}`;
function stored(uid?: string): DayPicks { try { const v = JSON.parse(localStorage.getItem(keyFor(uid)) ?? "null") as DayPicks | null; return v?.day === today() ? v : { day: today() }; } catch { return { day: today() }; } }

export function useTodayQuest() {
  const { user, loading: authLoading } = useAuth();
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

  const ready = wire !== null && atlas !== null && !authLoading && l.loaded;
  const [picks, setPicks] = useState<DayPicks | null>(null);
  useEffect(() => {
    if (!ready) return;
    const d = dayIndex(), kept = stored(user?.id), unread = (x: { ref: string }) => !isDone(l, x.ref);
    const steps = PATHS.flatMap((p) => p.steps.filter((s) => s.ref.startsWith("lesson:")));
    const next: DayPicks = {
      day: kept.day,
      wire: choose(kept.wire, wire, unread)?.ref,
      atlas: choose(kept.atlas, atlas, unread, d)?.ref,
      lesson: choose(kept.lesson, steps, unread)?.ref,
    };
    try { localStorage.setItem(keyFor(user?.id), JSON.stringify(next)); } catch { /* private mode: picks last for this visit */ }
    setPicks(next);
  }, [ready, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- chosen once per day and person, not on every tick

  const quest = useMemo(() => {
    if (!picks) return [];
    const w = wire?.find((x) => x.ref === picks.wire), a = atlas?.find((x) => x.ref === picks.atlas);
    const lesson = PATHS.flatMap((p) => p.steps).find((s) => s.ref === picks.lesson);
    const track = trackById(TRACKS_OF_DAY[dayIndex() % TRACKS_OF_DAY.length])!, game = mindGameOfDay();
    return [
      w ? { icon: Newspaper, label: "Today on the Wire", ref: w.ref, title: w.title, summary: w.summary } : null,
      a ? { icon: Orbit, label: "From the Record", ref: a.ref, title: a.title, summary: a.summary } : null,
      lesson ? { icon: BookOpen, label: "Your next lesson", ref: lesson.ref, title: lesson.title, summary: null } : null,
      { icon: AudioLines, label: "Three minutes of sound", ref: practiceRef("listen"), title: track.title, summary: track.desc, track: track.id, practice: "listen" },
      { icon: BrainCircuit, label: "Train your mind", ref: practiceRef("play"), title: game.name, summary: game.desc, href: `/games?game=${game.key}`, practice: "play" },
    ].filter(Boolean) as QuestItem[];
  }, [wire, atlas, picks]);
  const done = quest.filter((q) => questDone(l, q)).length;
  return { quest, done, loading: !picks, learning: l };
}
