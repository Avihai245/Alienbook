"use client";
// What this visitor has finished. Members: the learning log on the server. Everyone else: this browser.
import { useEffect, useState } from "react";
import { isDone, recordLearning, useLearning } from "@/features/learn/learning";

const KEY = "ab-scripts";
const read = (): string[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
export const lessonRef = (id: string) => `lesson:script-${id}`;
export const cipherRef = (day: number) => `lesson:cipher-${day}`;

export function useFinished() {
  const l = useLearning();
  const [local, setLocal] = useState<string[]>([]);
  useEffect(() => setLocal(read()), []);
  return {
    done: (ref: string) => local.includes(ref) || isDone(l, ref, "quiz"),
    /** stars: 0 to 3, the scale the learning log uses. */
    finish: (ref: string, stars: number) => {
      const next = [...new Set([...read(), ref])].slice(-200);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
      setLocal(next);
      void recordLearning(ref, "quiz", stars);
    },
  };
}
