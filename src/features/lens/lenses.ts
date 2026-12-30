// The lenses of the Alienbook camera. A lens is only data: the engine (engine.ts) turns it into pixels on the device.
// Kept free of browser code, so pages, share cards and tests can use it.

type RGB = [number, number, number];
/** How a face is repainted. Colours are 0–1; amounts are 0–1 unless noted. */
export type Look = {
  dark: RGB; mid: RGB; light: RGB;
  /** Scales pressed into the skin. */
  scales: number; gloss: number;
  /** How much of the person's own wrinkles, lips and beard still shows. */
  detail: number;
  /** 1 slit pupils · 2 large black almonds · 3 glowing iris. */
  eyes: 0 | 1 | 2 | 3; iris: RGB;
  /** Glowing markings along the cheeks and brow. */
  marks: number; glow: RGB;
  /** Bone structure: crown grows, jaw narrows (negative widens), eyes grow. */
  crown: number; jaw: number; eyeSize: number;
  /** How far the skin replaces the person's own (1 = fully). */
  cover: number;
  tongue?: boolean;
  third?: boolean;
};
export type Scene = "none" | "universe" | "stardust" | "abduction" | "evidence";
export type LensId = "none" | "which" | "reptilian" | "grey" | "universe" | "stardust" | "pleiadian" | "abduction" | "evidence" | "arcturian" | "thirdeye" | "andromedan" | "mantis";
export type Lens = {
  id: LensId; name: string;
  /** Shown while the lens is on: what to do with it. */
  hint: string;
  /** One line for the share card and the roulette result. */
  line: string;
  /** Round thumbnail: a picture from /public, or a CSS background. */
  thumb: { src: string } | { css: string };
  scene?: Scene; look?: Look;
  /** Works without a face, so also with the back camera. */
  anywhere?: boolean;
};

export const LENSES: Lens[] = [
  { id: "none", name: "No lens", hint: "", line: "", thumb: { css: "radial-gradient(circle at 35% 30%,#fff,#b9b9c6)" }, anywhere: true },
  { id: "which", name: "Which being are you?", hint: "Look at the camera. Tap to spin again", line: "Spin it and find out who looks back at you.", thumb: { css: "conic-gradient(from 20deg,#3fd07d,#7ec8e3,#b58cff,#ff6bd6,#ffb14a,#3fd07d)" } },
  { id: "reptilian", name: "Reptilian", hint: "Open your mouth", line: "Cold blood, warm smile.", thumb: { src: "/species/reptilian.webp" },
    look: { dark: [0.07, 0.11, 0.035], mid: [0.33, 0.42, 0.13], light: [0.72, 0.68, 0.32], scales: 1, gloss: 0.75, detail: 0.85, eyes: 1, iris: [1, 0.72, 0.1], marks: 0, glow: [0.45, 1, 0.2], crown: 0.06, jaw: -0.1, eyeSize: 0.16, cover: 1, tongue: true } },
  { id: "grey", name: "Grey", hint: "Blink slowly", line: "Says nothing. Knows everything.", thumb: { src: "/species/grey.webp" },
    look: { dark: [0.2, 0.22, 0.25], mid: [0.55, 0.58, 0.61], light: [0.78, 0.8, 0.82], scales: 0, gloss: 0.4, detail: 0.22, eyes: 2, iris: [0.02, 0.02, 0.03], marks: 0, glow: [0.6, 0.8, 1], crown: 0.34, jaw: 0.42, eyeSize: 0.2, cover: 1 } },
  { id: "universe", name: "Universe", hint: "Open your mouth", line: "The whole sky behind you, and some of it on you.", thumb: { src: "/guides/photos/nebula.jpg" }, scene: "universe",
    look: { dark: [0, 0, 0], mid: [0, 0, 0], light: [0, 0, 0], scales: 0, gloss: 0, detail: 1, eyes: 3, iris: [0.45, 0.75, 1], marks: 2, glow: [0.85, 0.9, 1], crown: 0, jaw: 0, eyeSize: 0.05, cover: 0 } },
  { id: "stardust", name: "Made of stars", hint: "Move slowly", line: "You are what the stars left behind.", thumb: { css: "radial-gradient(circle at 50% 38%,#fff 0 3%,transparent 4%),radial-gradient(circle at 50% 45%,#ff9e5e,#5b2be0 45%,#05050f 75%)" }, scene: "stardust", anywhere: true },
  { id: "pleiadian", name: "Starseed", hint: "Smile and shine", line: "Light carrier, a little far from home.", thumb: { src: "/species/pleiadian.webp" },
    look: { dark: [0.03, 0.1, 0.26], mid: [0.17, 0.42, 0.7], light: [0.55, 0.82, 0.95], scales: 0, gloss: 0.5, detail: 0.85, eyes: 3, iris: [0.35, 0.95, 1], marks: 1, glow: [0.45, 0.95, 1], crown: 0, jaw: 0.06, eyeSize: 0.2, cover: 0.92 } },
  { id: "abduction", name: "Abduction", hint: "Look up", line: "They finally came. They came for you.", thumb: { css: "radial-gradient(ellipse 60% 16% at 50% 24%,#dfe8ff 0 60%,transparent 64%),conic-gradient(from 155deg at 50% 24%,transparent 0 0,#9fd0ff 0 50deg,transparent 50deg),#071022" }, scene: "abduction", anywhere: true },
  { id: "evidence", name: "Evidence", hint: "Act natural", line: "Released under the freedom of information act.", thumb: { css: "repeating-linear-gradient(0deg,rgba(0,0,0,.35) 0 2px,transparent 2px 4px),radial-gradient(circle,#7dffa0,#0c4d22 60%,#021007)" }, scene: "evidence", anywhere: true },
  { id: "arcturian", name: "Arcturian", hint: "Tilt your head", line: "The healer. Has seen how this ends, and is calm.", thumb: { src: "/species/arcturian.webp" },
    look: { dark: [0.05, 0.08, 0.3], mid: [0.25, 0.36, 0.78], light: [0.62, 0.72, 1], scales: 0, gloss: 0.6, detail: 0.35, eyes: 2, iris: [0.05, 0.05, 0.22], marks: 1, glow: [0.65, 0.6, 1], crown: 0.24, jaw: 0.26, eyeSize: 0.14, cover: 1 } },
  { id: "thirdeye", name: "Third eye", hint: "Close your eyes", line: "It opens when the other two close.", thumb: { css: "radial-gradient(circle at 50% 50%,#fff 0 8%,#0a0014 9% 16%,#c08bff 17% 34%,#fff 35% 40%,#3a1272 41%,#0a0014 75%)" },
    look: { dark: [0, 0, 0], mid: [0, 0, 0], light: [0, 0, 0], scales: 0, gloss: 0, detail: 1, eyes: 0, iris: [0.75, 0.5, 1], marks: 0, glow: [0.75, 0.5, 1], crown: 0, jaw: 0, eyeSize: 0, cover: 0, third: true } },
  { id: "andromedan", name: "Andromedan", hint: "Smile", line: "Never owned anything. Never lost anything.", thumb: { src: "/species/andromedan.webp" },
    look: { dark: [0.14, 0.03, 0.2], mid: [0.5, 0.24, 0.66], light: [0.93, 0.68, 0.92], scales: 0, gloss: 0.7, detail: 0.8, eyes: 3, iris: [1, 0.62, 0.95], marks: 1, glow: [1, 0.6, 0.95], crown: 0.05, jaw: 0.1, eyeSize: 0.22, cover: 0.92 } },
  { id: "mantis", name: "Mantis", hint: "Turn your head", line: "Patient. Very, very patient.", thumb: { src: "/species/mantis.webp" },
    look: { dark: [0.06, 0.15, 0.03], mid: [0.32, 0.62, 0.14], light: [0.8, 0.92, 0.42], scales: 0.35, gloss: 0.9, detail: 0.3, eyes: 2, iris: [0.12, 0.05, 0.01], marks: 0, glow: [0.8, 1, 0.3], crown: 0.2, jaw: 0.55, eyeSize: 0.24, cover: 1 } },
];
export const lensById = (id: string | null | undefined) => LENSES.find((l) => l.id === id);
/** Who the roulette can land on. */
export const ROULETTE: LensId[] = ["reptilian", "grey", "pleiadian", "arcturian", "andromedan", "mantis"];

// A post made with a lens carries its hashtag, so it can be found and tried by the next person without a new column.
const tagOf = (id: LensId) => ({ which: "WhichBeingAreYou", thirdeye: "ThirdEyeLens" } as Partial<Record<LensId, string>>)[id] ?? id[0].toUpperCase() + id.slice(1) + "Lens";
export const lensTag = (id: LensId) => (id === "none" ? "" : `#${tagOf(id)}`);
const BY_TAG = new Map(LENSES.filter((l) => l.id !== "none").map((l) => [tagOf(l.id).toLowerCase(), l]));
/** The lens a post was made with, if any. */
export function lensOf(content: string | null | undefined): Lens | undefined {
  for (const m of (content ?? "").matchAll(/#(\w+)/g)) { const l = BY_TAG.get(m[1].toLowerCase()); if (l) return l; }
  return undefined;
}
/** The caption without the lens hashtag at its end: the "Try it" button already says it. */
export function withoutLensTag(content: string): string {
  const m = /\s*#(\w+)\s*$/.exec(content);
  return m && BY_TAG.has(m[1].toLowerCase()) ? content.slice(0, m.index) : content;
}
