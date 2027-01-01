// What a picture can look like, the shapes it can have, and the link that leads to the very place it was made.
import { clock, trackOf } from "./tracks";
import { WORLDS, WORLD_KEYS, type WorldKey } from "./data";

export const FRAMES = [{ key: "post", name: "Post", w: 1080, h: 1350 }, { key: "reel", name: "Reel", w: 1080, h: 1920 }, { key: "square", name: "Square", w: 1260, h: 1260 }, { key: "wide", name: "Wide", w: 1920, h: 1080 }] as const;
export type FrameKey = (typeof FRAMES)[number]["key"];
type Step = ["saturate" | "contrast" | "brightness" | "sepia", number];
export const LOOKS: readonly { key: string; name: string; steps: readonly Step[] }[] = [
  { key: "true", name: "As it is", steps: [] }, { key: "vivid", name: "Vivid", steps: [["saturate", 1.45], ["contrast", 1.1]] }, { key: "film", name: "Old film", steps: [["sepia", 0.42], ["contrast", 0.92], ["brightness", 1.06]] },
  { key: "noir", name: "Noir", steps: [["saturate", 0], ["contrast", 1.35]] }, { key: "1947", name: "1947", steps: [["sepia", 1], ["contrast", 1.1], ["brightness", 0.94]] }, { key: "dream", name: "Dream", steps: [["contrast", 0.82], ["brightness", 1.16], ["saturate", 1.2]] },
];
/** For the live picture. */
export const css = (steps: readonly Step[]) => steps.map(([k, v]) => `${k}(${v})`).join(" ") || "none";
/** The same look as numbers: three rows of red, green, blue and a shift. Some phones cannot draw with a filter. */
export function matrix(steps: readonly Step[]): number[] {
  let m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  for (const [k, v] of steps) {
    const s = 1 - v, c = (1 - v) / 2, n = k === "brightness" ? [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0] : k === "contrast" ? [v, 0, 0, c, 0, v, 0, c, 0, 0, v, c] : k === "saturate" ? [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0]
      : [0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s, 0, 0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s, 0, 0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s, 0];
    const o: number[] = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) o.push(n[r * 4] * m[q] + n[r * 4 + 1] * m[4 + q] + n[r * 4 + 2] * m[8 + q] + (q === 3 ? n[r * 4 + 3] : 0)); m = o;
  } return m;
}
/** Colours a picture in place. */
export function tint(px: Uint8ClampedArray, steps: readonly Step[]) { if (!steps.length) return; const m = matrix(steps); for (let i = 0; i < px.length; i += 4) { const r = px[i], g = px[i + 1], b = px[i + 2]; px[i] = m[0] * r + m[1] * g + m[2] * b + m[3] * 255; px[i + 1] = m[4] * r + m[5] * g + m[6] * b + m[7] * 255; px[i + 2] = m[8] * r + m[9] * g + m[10] * b + m[11] * 255; } }

export type Spot = { w: WorldKey; x: number; z: number };
/** The address of a place in the game. Nobody is in it: only a world and a point on its ground. */
export const spotPath = (q: Spot | null) => (q ? `/every-world?at=${q.w}.${Math.round(q.x)}.${Math.round(q.z)}` : "/every-world");
export function readSpot(v: string | null | undefined): Spot | null { const m = /^([a-z]{2,12})\.(-?\d{1,5})\.(-?\d{1,5})$/.exec(v ?? ""); if (!m || !WORLD_KEYS.includes(m[1] as WorldKey)) return null; const x = +m[2], z = +m[3]; return Math.hypot(x, z) < 11900 ? { w: m[1] as WorldKey, x, z } : null; }
export const spotName = (q: Spot) => WORLDS[q.w].name;
/** What a link in a post leads to, when it is one of ours. */
export function worldPlay(path: string): string | null { const [p, s] = path.split("?"); if (!s) return null; if (p === "/street-race" || p === "/star-race") { const d = readDare(new URLSearchParams(s).get("beat")); return d && dareName(d); } if (p !== "/every-world") return null; const q = readSpot(new URLSearchParams(s).get("at")); return q ? `Go to this place in ${spotName(q)}` : null; }

/** A race somebody finished, and the time to beat. */
export type Dare = { key: string; time: number };
export const darePath = (d: Dare) => `${trackOf(d.key)?.kind === "ship" ? "/star-race" : "/street-race"}?beat=${d.key}.${Math.round(d.time * 100)}`;
export function readDare(v: string | null | undefined): Dare | null { const m = /^([a-z0-9_-]{1,40})\.(\d{3,6})$/i.exec(v ?? ""), t = m && trackOf(m[1]); return m && t && +m[2] >= 1000 ? { key: m[1], time: +m[2] / 100 } : null; }
export const dareName = (d: Dare) => `Beat ${clock(d.time)} on ${trackOf(d.key)!.name}`;
