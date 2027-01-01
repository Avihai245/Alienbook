import { ARCADE_CATALOG, type ArcadeEntry } from "./arcade-catalog";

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

const CAT_ICON: Record<string, GameEntry["icon"]> = { Reflex: "Zap", Focus: "Eye", Memory: "BrainCircuit", Logic: "Grid2x2", Rhythm: "AudioLines", Speed: "Rocket", Intuition: "Eye" };

// Perception games (engine/ab-inner.ts). `unit` defaults to points.
const INNER: (ArcadeEntry & { unit?: string })[] = [
  { key: "wide_gaze", name: "Wide Gaze", desc: "One flash. See the centre and the edge at the same time, faster every round.", cat: "Focus", help: "Hold your eyes on the centre. Then say what was there and where the light flashed." },
  { key: "hidden_current", name: "Hidden Current", desc: "A shared direction hides inside random motion. Find it as it fades.", cat: "Focus", help: "Tap the side, or press the arrow key, for the direction most dots share." },
  { key: "star_keeper", name: "Star Keeper", desc: "Hold on to your stars while identical ones drift all around them.", cat: "Focus", help: "Remember the glowing stars, follow them, then tap them." },
  { key: "flame_gaze", name: "Flame Gaze", desc: "Stay with one flame and catch the moment it changes. Inspired by the yogic practice of trataka.", cat: "Focus", help: "Watch the flame. Tap, or press Space, only when it changes." },
  { key: "symbol_sense", name: "Symbol Sense", desc: "The classic 25-card intuition test. Every card is a fair draw, so chance alone gives about 5.", cat: "Intuition", help: "Sense the hidden card, then tap a symbol or press 1 to 5.", unit: "of 25" },
  { key: "inner_clock", name: "Inner Clock", desc: "No clock, no count on screen. Feel the seconds and stop on time.", cat: "Intuition", help: "Tap to begin, feel the seconds pass, tap to stop.", unit: "of 500" },
];

export const GAMES: GameEntry[] = [
  ...BUILT_IN,
  ...INNER.map((c) => ({ ...c, kind: "arcade" as const, icon: CAT_ICON[c.cat] ?? "Eye", unit: c.unit ?? "pts" })),
  ...ARCADE_CATALOG.map((c) => ({ ...c, kind: "arcade" as const, icon: CAT_ICON[c.cat] ?? "Zap", unit: "pts" })),
];
/** The 3D games. Each has a page of its own and is not one of the quick games, but they share the leaderboard. */
export type WorldGame = GameEntry & { path: string; img: string };
export const EVERY_WORLD: WorldGame = { key: "every_world", kind: "arcade", icon: "Rocket", name: "Every World", desc: "Las Vegas, New York and San Francisco by their real streets, Area 51 and three galaxies. Drive, take ships, work for credits and fly through a black hole.", cat: "Open world", help: "Play it on its own page.", unit: "credits earned", path: "/every-world", img: "/games/every-world.webp" };
export const WORLD_GAMES: WorldGame[] = [EVERY_WORLD,
  { key: "street_race", kind: "arcade", icon: "Zap", name: "Street Race", desc: "Six cars on the real streets of Las Vegas, New York and San Francisco.", cat: "Racing", help: "Play it on its own page.", unit: "pts", path: "/street-race", img: "/games/street-race.webp" },
  { key: "star_race", kind: "arcade", icon: "Rocket", name: "Star Race", desc: "Six ships through the rings, over three cities and across Mars.", cat: "Racing", help: "Play it on its own page.", unit: "pts", path: "/star-race", img: "/games/star-race.webp" },
];
export const worldGame = (key: string) => WORLD_GAMES.find((g) => g.key === key);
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

/** The ten that train something nameable: what each one asks of the mind, one a day on the Today card. */
export const MIND_GAMES: [string, string][] = [
  ["dualnback", "Working memory"], ["nback", "Working memory"], ["span_rev", "Working memory"], ["recall_mirror", "Spatial memory"], ["match", "Recall"],
  ["stroop", "Attention"], ["gonogo", "Self-control"], ["rotate", "Spatial thinking"], ["sequence", "Reasoning"], ["math_surge", "Mental math"],
];
/** One of the ten each day, the same for everyone (UTC, like the karma day). */
export function mindGameOfDay(now = Date.now()): GameEntry {
  return GAME_BY_KEY.get(MIND_GAMES[Math.floor(now / 864e5) % MIND_GAMES.length][0]) ?? GAMES[0];
}
