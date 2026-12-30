// The two training paths on /games: "Train your mind" and "Train your third eye". Each path is a set of games, a
// three-game session that changes every day, and a plain statement of what research does and does not show.
// Progress is kept on this device only.

export type GoalKey = "mind" | "third-eye";
export type Goal = {
  key: GoalKey; title: string; sub: string; demo: string; color: string; games: string[];
  /** One game from each slot makes the daily session, so a session always mixes skills. */
  slots: [string[], string[], string[]];
  evidence: string; source: { label: string; href: string }; sound: string;
};

export const GOALS: Goal[] = [
  {
    key: "mind", title: "Train your mind", sub: "Memory, logic and self-control", demo: "dualnback", color: "#20f6d3",
    slots: [["dualnback", "nback2", "span_rev", "span", "recall_grid", "recall_mirror", "nback"], ["sequence", "rotate", "math_surge", "math_mind"], ["stroop", "gonogo", "odd_shape"]],
    games: ["dualnback", "nback2", "nback", "span", "span_rev", "recall_grid", "recall_mirror", "echo", "sequence", "rotate", "math_surge", "math_mind", "stroop", "gonogo", "odd_shape", "match"],
    evidence: "Practice reliably makes people better at the trained skill and at close relatives of it. Evidence that it carries over to everyday life is limited, so play for the skill and the fun.",
    source: { label: "Harris, Wilson and Vine, 2018 review of 43 studies", href: "https://doi.org/10.3389/fpsyg.2018.00709" }, sound: "/sound?cat=mind",
  },
  {
    key: "third-eye", title: "Train your third eye", sub: "Awareness, perception and intuition", demo: "flame_gaze", color: "#b58cff",
    slots: [["wide_gaze", "star_keeper", "hidden_current"], ["flame_gaze", "pulse", "odd_fine", "odd_hue"], ["symbol_sense", "inner_clock", "recall_stars", "whack_eye"]],
    games: ["wide_gaze", "star_keeper", "hidden_current", "flame_gaze", "symbol_sense", "inner_clock", "recall_stars", "whack_eye", "pulse", "odd_fine", "odd_hue", "lanes_bowl"],
    evidence: "The third eye is a spiritual tradition, not something a game can switch on. What these games practise is real: wide attention, tracking and stillness. In one study of 41 young adults, spatial memory scores were higher after trataka, the steady flame gaze.",
    source: { label: "Swathi, Bhat and Saoji, 2021", href: "https://doi.org/10.3389/fpsyg.2021.773049" }, sound: "/sound?cat=third-eye",
  },
];
export const goalOf = (k: string | null | undefined) => GOALS.find((g) => g.key === k) ?? null;

/** Local calendar day as YYYY-MM-DD, so a session turns over at the player's own midnight. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayNumber = (day: string) => Math.round(Date.parse(day + "T00:00:00Z") / 864e5);

/** Today's three games: one per slot, moving on by one each day. */
export function sessionFor(goal: Goal, day = dayKey()): string[] {
  const n = dayNumber(day);
  return goal.slots.map((s) => s[n % s.length]);
}

export type TrainingLog = Record<string, Partial<Record<GoalKey, string[]>>>;
/** Records a finished game. Returns the same object when nothing changed. Keeps the latest 400 days. */
export function recordPlay(log: TrainingLog, goal: Goal, game: string, day = dayKey()): TrainingLog {
  if (!sessionFor(goal, day).includes(game) || log[day]?.[goal.key]?.includes(game)) return log;
  const next = { ...log, [day]: { ...log[day], [goal.key]: [...(log[day]?.[goal.key] ?? []), game] } };
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 400));
}
const complete = (log: TrainingLog, day: string) => GOALS.some((g) => (log[day]?.[g.key]?.length ?? 0) >= 3);
/** Days in a row with a finished session. Today counts once finished, and does not break the run before that. */
export function streak(log: TrainingLog, day = dayKey()): number {
  let n = dayNumber(day), run = 0;
  const at = (x: number) => new Date(x * 864e5).toISOString().slice(0, 10);
  if (!complete(log, at(n))) n--;
  while (complete(log, at(n))) { run++; n--; }
  return run;
}

const KEY = "ab_training";
export function loadLog(): TrainingLog { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } }
export function saveLog(log: TrainingLog) { try { localStorage.setItem(KEY, JSON.stringify(log)); } catch { /* private mode */ } }
