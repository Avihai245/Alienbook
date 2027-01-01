// "The sound of your name": every letter is a note, and the whole name picks the key, the instrument, the place and the
// figure its sound draws. Worked out from the letters alone, so the same name always sounds the same. Pure, for tests.
import type { Figure } from "@/features/brand/figure";
import type { Track } from "./sound-engine";

export const NAME_MAX = 24;
type Voice = NonNullable<Track["melody"]>["voice"];
export type NameSound = {
  name: string; letters: string[]; notes: number[]; voice: Voice; hz: number; bpm: number; figure: Figure; color: string; place: string; slug: string;
};
const VOICES: { voice: Voice; say: string }[] = [{ voice: "piano", say: "soft piano" }, { voice: "harp", say: "harp" }, { voice: "kalimba", say: "kalimba" }];
const KEYS = [174.6, 196, 220, 246.9, 261.6, 293.7];
/** Places with open sky in the middle, where the figure can hang, and a colour that belongs to each. */
const PLACES: [string, string][] = [["ocean", "#7fe0e6"], ["moon", "#a9b8ff"], ["sun", "#ffc27a"], ["andro", "#d9a6ff"], ["lemuria", "#ffb3a0"], ["pleia", "#9fc4ff"], ["432", "#a8e6b0"], ["joy528", "#ffd59a"]];

/** A name as people write it, in any alphabet: letters, marks, spaces, hyphens and apostrophes. Null when nothing is left. */
export function cleanName(raw: string | null | undefined): string | null {
  const s = (raw ?? "").normalize("NFC").replace(/[’`´]/g, "'").replace(/[^\p{L}\p{M}' -]/gu, "").replace(/\s+/g, " ").trim();
  const cut = [...s].slice(0, NAME_MAX).join("").trim();
  return /\p{L}/u.test(cut) ? cut : null;
}
function hash(s: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (const c of s) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length];

export function nameSound(raw: string | null | undefined): NameSound | null {
  const name = cleanName(raw); if (!name) return null;
  const key = name.toLocaleLowerCase("en"), letters = [...name].filter((c) => /\p{L}/u.test(c));
  // Neighbouring letters of an alphabet are neighbouring notes, folded into two octaves of a five-note scale.
  const notes = letters.map((c) => { const k = c.toLocaleLowerCase("en").normalize("NFD").codePointAt(0)! % 16; return k > 8 ? 16 - k : k; });
  const [place, color] = pick(PLACES, hash(key, 4));
  return {
    name, letters, notes, voice: pick(VOICES, hash(key, 1)).voice, hz: pick(KEYS, hash(key, 2)), bpm: 58 + (hash(key, 3) % 5) * 4, place, color,
    figure: { petals: 3 + (hash(key, 5) % 11), rings: 2 + (hash(key, 6) % 4), twist: 2 + (hash(key, 7) % 4) }, slug: encodeURIComponent(name),
  };
}
/** From an address: decoded once, and only accepted when it is already a clean name. */
export function readNameSlug(slug: string): NameSound | null {
  try { const raw = decodeURIComponent(slug), s = nameSound(raw); return s && s.name === raw.normalize("NFC").trim() ? s : null; } catch { return null; }
}
export const nameTrack = (s: NameSound): Track => ({
  id: `name:${s.slug}`, title: s.name, cat: "songs", hz: s.hz, beat: 6, desc: "", noise: "waves", bowls: true, chord: [1, 1.5, 2], color: s.color,
  melody: { voice: s.voice, bpm: s.bpm, motif: s.notes }, dur: 1200, durLabel: "20 min", hzLabel: `${Math.round(s.hz)} Hz`,
});
export const nameLine = (s: NameSound) => `${s.letters.length} ${s.letters.length === 1 ? "letter" : "letters"}, ${s.letters.length} ${s.letters.length === 1 ? "note" : "notes"}, played on ${VOICES.find((v) => v.voice === s.voice)!.say} around ${Math.round(s.hz)} Hz.`;
export const nameShare = (s: NameSound) => `This is what the name ${s.name} sounds like. What does yours sound like?`;
