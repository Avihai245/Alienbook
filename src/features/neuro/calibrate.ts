// Turns the short aim test in NeuroSetup into settings. Pure, so it is unit-tested (tests/unit/neuro.test.ts).
export type NeuroMode = "click" | "dwell";
/** One target of the aim test: distance from its centre when it was hit (px), and misses (click) or slips off it (hold). */
export type AimSample = { error: number; misses: number };
export type Aim = { large: boolean; reach: number; dwellMs: number };

export const DWELL_MIN = 600, DWELL_MAX = 2400, DWELL_STEP = 200;
export const DEFAULT_AIM: Aim = { large: true, reach: 24, dwellMs: 1200 };

const median = (n: number[]) => { const s = [...n].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Larger controls, a wider reach and a longer hold for a cursor that drifts; quicker ones for a steady cursor. */
export function recommend(samples: AimSample[]): Aim {
  if (!samples.length) return DEFAULT_AIM;
  const error = median(samples.map((s) => s.error));
  const missRate = samples.reduce((n, s) => n + s.misses, 0) / samples.length;
  return {
    large: error > 20 || missRate >= 0.5,
    reach: Math.round(Math.min(40, Math.max(12, error * 0.8 + missRate * 8))),
    dwellMs: missRate === 0 ? 800 : missRate < 1 ? 1200 : 1600,
  };
}

export const stepDwell = (ms: number, by: 1 | -1) => Math.min(DWELL_MAX, Math.max(DWELL_MIN, ms + by * DWELL_STEP));

/** Digits typed for a date field, shown as they build up: 19900517 -> 1990-05-17. */
export const dateDraft = (s: string) => { const d = s.replace(/\D/g, "").slice(0, 8); return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join("-"); };
