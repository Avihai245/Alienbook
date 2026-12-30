import { ARCADE_CATALOG } from "./arcade-catalog";

export type GameKind = "match" | "trivia" | "signal" | "arcade";
export type GameEntry = {
  key: string; name: string; desc: string; cat: string; help: string; kind: GameKind;
  icon: "Grid2x2" | "BrainCircuit" | "Worm" | "Blocks" | "Rocket" | "AudioLines" | "Target" | "Zap" | "Eye";
  /** Lineage Match ranks by moves, fewer is better. Everything else: higher is better. */
  lowerIsBetter?: boolean;
  unit: string;
};

// Built-in games from Alienbook v2 (S:4296-4353). Keys match public.game_catalog. "Signal Pulse" uses the
// key `signal` because ab-brain.js registers its own `pulse` ("Pulse Lock").
const BUILT_IN: GameEntry[] = [
  { key: "match", kind: "match", icon: "Grid2x2", name: "Lineage Match", desc: "Find the matching lineage pairs in the fewest moves.", cat: "Memory", help: "Flip two cards at a time.", lowerIsBetter: true, unit: "moves" },
  { key: "trivia", kind: "trivia", icon: "BrainCircuit", name: "Lineage Trivia", desc: "Eight descriptions. Name the lineage each one belongs to.", cat: "Memory", help: "Pick an answer, then continue.", unit: "of 8" },
  { key: "snake", kind: "arcade", icon: "Worm", name: "Serpent Grid", desc: "Guide the serpent, eat the light, never touch yourself. Speed rises with every orb.", cat: "Reflex", help: "Arrow keys, WASD or tap a direction.", unit: "pts" },
  { key: "breaker", kind: "arcade", icon: "Blocks", name: "Orbit Breaker", desc: "Bounce the orb off your paddle and clear every brick. Three lives, rising speed.", cat: "Reflex", help: "Move the paddle with mouse, touch or arrow keys.", unit: "pts" },
  { key: "runner", kind: "arcade", icon: "Rocket", name: "Void Runner", desc: "Steer through a falling asteroid field. Survive as long as you can.", cat: "Reflex", help: "Drag or use the arrow keys to dodge.", unit: "pts" },
  { key: "echo", kind: "arcade", icon: "AudioLines", name: "Echo Sequence", desc: "Watch the pattern of lights, then repeat it. One more step every round.", cat: "Memory", help: "Tap the lights, or press the arrow keys.", unit: "rounds" },
  { key: "signal", kind: "signal", icon: "Target", name: "Signal Pulse", desc: "Lock the moving signal inside the center band. Ten rounds, rising speed.", cat: "Focus", help: "Press Lock signal (or Space) when the marker is in the band.", unit: "of 30" },
];

const CAT_ICON: Record<string, GameEntry["icon"]> = { Reflex: "Zap", Focus: "Eye", Memory: "BrainCircuit", Logic: "Grid2x2", Rhythm: "AudioLines", Speed: "Rocket" };

export const GAMES: GameEntry[] = [
  ...BUILT_IN,
  ...ARCADE_CATALOG.map((c) => ({ ...c, kind: "arcade" as const, icon: CAT_ICON[c.cat] ?? "Zap", unit: "pts" })),
];
export const GAME_BY_KEY = new Map(GAMES.map((g) => [g.key, g]));
export const CATEGORIES = Array.from(new Set(GAMES.map((g) => g.cat)));
/** Arcade games render a live bot demo on their card; the rest use the animated cover. */
export const COVER_OF: Record<string, "match" | "trivia" | "pulse"> = { match: "match", trivia: "trivia", signal: "pulse" };

export function formatScore(g: GameEntry | undefined, score: number) {
  if (!g) return score.toLocaleString("en-US");
  if (g.lowerIsBetter) return `${score} moves`;
  if (g.unit.startsWith("of")) return `${score} ${g.unit}`;
  return `${score.toLocaleString("en-US")} ${g.unit}`;
}

/** The ten that train something nameable: what each one asks of the mind, in the order Games shows them. */
export const MIND_GAMES: [string, string][] = [
  ["dualnback", "Working memory"], ["nback", "Working memory"], ["span_rev", "Working memory"], ["recall_mirror", "Spatial memory"], ["match", "Recall"],
  ["stroop", "Attention"], ["gonogo", "Self-control"], ["rotate", "Spatial thinking"], ["sequence", "Reasoning"], ["math_surge", "Mental math"],
];
const MIND = new Set(MIND_GAMES.map(([k]) => k));
export const ARCADE: GameEntry[] = GAMES.filter((g) => !MIND.has(g.key));
/** One of the ten each day, the same for everyone (UTC, like the karma day). */
export function mindGameOfDay(now = Date.now()): GameEntry {
  return GAME_BY_KEY.get(MIND_GAMES[Math.floor(now / 864e5) % MIND_GAMES.length][0]) ?? GAMES[0];
}
