"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import type { AppError } from "@/lib/errors";
import { courseContent, type Lesson } from "./content";
import { getAcademy, type AcademyChannel, type DbLesson, type LessonProgress } from "./api";

export type Course = AcademyChannel & {
  lessons: Lesson[];
  community: string | null;
  done: Set<string>;
  doneCount: number;
  pct: number;
  color: string;
  speciesKey: string;
  speciesName: string;
  speciesColor: string;
  nextLesson: Lesson | null;
};

/** Some stored teasers were cut at a fixed length mid-word; end those on a word with an ellipsis. */
function tidyTeaser(t: string | null) {
  if (!t) return t;
  const s = t.trim();
  if (/[.!?…"”')\]]$/.test(s)) return s;
  const cut = s.lastIndexOf(" ");
  return (cut > 40 ? s.slice(0, cut) : s).replace(/[\s,;:—-]+$/, "") + "…";
}

export function toCourse(ch: AcademyChannel, progress: LessonProgress[], dbLessons: DbLesson[] = []): Course {
  const content = courseContent(ch);
  const lessons: Lesson[] = content?.lessons ?? dbLessons.filter((l) => l.channel_id === ch.id).sort((a, b) => a.position - b.position).map((l) => ({ id: l.id, title: l.title, body: l.body, visual: null }));
  const keys = new Set(lessons.map((l) => l.id));
  const done = new Set(progress.filter((p) => p.channel_id === ch.id && keys.has(p.lesson_key)).map((p) => p.lesson_key));
  const sk = speciesKeyFromName(ch.species);
  return {
    ...ch, teaser: tidyTeaser(ch.teaser), lessons, community: content?.community ?? null, done, doneCount: done.size,
    pct: lessons.length ? Math.round((done.size / lessons.length) * 100) : 0,
    color: ch.tag_color && /^#[0-9a-fA-F]{6}$/.test(ch.tag_color) ? ch.tag_color : "#d3f82b",
    speciesKey: sk, speciesName: SPECIES[sk].name, speciesColor: SPECIES[sk].badgeColor,
    nextLesson: lessons.find((l) => !done.has(l.id)) ?? lessons[0] ?? null,
  };
}

/** Catalog from the `channels` table plus the caller's unlocks and server-side lesson progress. */
export function useAcademy() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<{ channels: AcademyChannel[]; progress: LessonProgress[]; dbLessons: DbLesson[] } | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const load = useCallback(async () => {
    try { setError(null); setData(await getAcademy()); } catch (e) { setError(e as AppError); }
  }, []);
  useEffect(() => { if (!authLoading) void load(); }, [load, authLoading, user?.id]);

  const courses = useMemo(() => (data ? data.channels.map((c) => toCourse(c, data.progress, data.dbLessons)) : null), [data]);

  const patch = useCallback((fn: (d: { channels: AcademyChannel[]; progress: LessonProgress[]; dbLessons: DbLesson[] }) => { channels: AcademyChannel[]; progress: LessonProgress[]; dbLessons: DbLesson[] }) => {
    setData((d) => (d ? fn(d) : d));
  }, []);

  return { courses, error, reload: load, patch, loading: !data && !error };
}

export const cleanTitle = (t: string) => t.replace(/^Lesson \d+\s*[—-]\s*/, "");
export const priceLabel = (c: Pick<Course, "price" | "unlocked">) => (c.unlocked ? (c.price === 0 ? "FREE" : "Unlocked") : c.price === 0 ? "FREE" : `✦ ${c.price.toLocaleString("en-US")} to unlock`);
