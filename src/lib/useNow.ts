import { useEffect, useState } from "react";

/**
 * useNow / formatRelative — a single, shared "live clock" for the whole app.
 *
 * Timestamps are computed from a real `created_at` ISO string against a ticking
 * `now`, so "just now" becomes "1m", "2m", "1h" on its own without a reload.
 * Nothing here is fabricated — it only re-renders honest, real timestamps.
 */

// ── Shared ticking clock (one interval for every subscriber) ────────────────
const listeners = new Set<() => void>();
let now = Date.now();
let started = false;

function ensureStarted() {
  if (started || typeof window === "undefined") return;
  started = true;
  // 20s cadence keeps sub-minute posts feeling live without wasting cycles.
  window.setInterval(() => {
    now = Date.now();
    listeners.forEach((l) => l());
  }, 20_000);
}

/**
 * useNow — subscribe a component to the shared clock. Returns the current
 * epoch-ms `now`, refreshed every 20s. Use with `formatRelative` to render
 * self-updating relative timestamps. On the server it is the time of this render, not of the process start.
 * In server-rendered markup use <Ago /> (components/ui/Ago), which survives cached HTML.
 */
export function useNow(): number {
  const [value, setValue] = useState<number>(() => (typeof window === "undefined" ? Date.now() : now));
  useEffect(() => {
    ensureStarted();
    const l = () => setValue(now);
    listeners.add(l);
    // Sync immediately in case the shared clock advanced before we mounted.
    setValue(Date.now());
    return () => {
      listeners.delete(l);
    };
  }, []);
  return value;
}

/**
 * formatRelative — turn a real ISO timestamp into a compact relative label.
 * Pure and SSR-safe. Pass the ticking `now` from `useNow()` to make it live.
 *
 *   <10s → "just now"   <60s → "12s"   <60m → "5m"
 *   <24h → "3h"         <7d  → "2d"    <5w  → "3w"
 *   older → an absolute date ("Mar 4" or "Mar 4, 2024")
 */
export function formatRelative(iso: string | undefined | null, nowMs: number = Date.now()): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diff = Math.max(0, nowMs - then);
  const s = Math.floor(diff / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const w = Math.floor(d / 7);
  if (w < 5) return `${w}w`;
  const date = new Date(then);
  const sameYear = date.getFullYear() === new Date(nowMs).getFullYear();
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}
