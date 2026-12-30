// Learn a script: five short lessons, each on a real way of writing from the Reading Room, and the daily cipher.
// Everything a visitor is asked can be checked: the numbers are computed, and the words are in the photographs.
import { READINGS } from "./readings";
import type { Line } from "./readings";

export type NumScript = "babylon" | "maya" | "plaque" | "greek";
export type Lesson = {
  id: string; title: string; reading: string; lead: string; rule: string[];
  /** Number scripts: the key to show, and the numbers to practise with, easy to hard. */
  num?: { script: NumScript; key: number[]; practise: number[] };
  /** Letter lessons: words cut out of the photograph. */
  words?: { box: NonNullable<Line["box"]>; word: string; means: string; wrong: string[]; hint: string }[];
  /** The last step: the same thing, on the real object. */
  real: { box?: NonNullable<Line["box"]>; script?: { script: NumScript; ns: number[] }; q: string; options: string[]; answer: number; why: string };
};

const GREEK: [number, string][] = [[800, "Ω"], [700, "Ψ"], [600, "Χ"], [500, "Φ"], [400, "Υ"], [300, "Τ"], [200, "Σ"], [100, "Ρ"], [90, "Ϙ"], [80, "Π"], [70, "Ο"], [60, "Ξ"], [50, "Ν"], [40, "Μ"], [30, "Λ"], [20, "Κ"], [10, "Ι"], [9, "Θ"], [8, "Η"], [7, "Ζ"], [6, "Ϛ"], [5, "Ε"], [4, "Δ"], [3, "Γ"], [2, "Β"], [1, "Α"]];
export const greekNumeral = (n: number) => { let s = ""; for (const [v, l] of GREEK) if (n >= v) { s += l; n -= v; } return s; };
/** Digits of n in a base, most significant first. */
export function digits(n: number, base: number): number[] {
  const out: number[] = [];
  do { out.unshift(n % base); n = Math.floor(n / base); } while (n > 0);
  return out;
}

export const LESSONS: Lesson[] = [
  { id: "babylon", title: "Count like a Babylonian", reading: "plimpton-322", lead: "Two marks, pressed into wet clay with a cut reed. With them you can write any number, and your clock still uses the system.",
    rule: ["A standing wedge is 1. A corner is 10.", "Count the corners and the wedges to get a number up to 59.", "For more, leave a gap. The group on the left counts sixties, the way 1:59 is one hour and fifty-nine minutes."],
    num: { script: "babylon", key: [1, 10, 5, 23], practise: [3, 12, 34, 40, 59, 61, 75, 119, 132, 169] },
    real: { box: [46.5, 18.5, 30, 6], q: "This is row 1 of the real tablet. Which two numbers are pressed here?", options: ["119 and 169", "59 and 49", "19 and 29", "159 and 249"], answer: 0, why: "1 and 59 is 60 + 59 = 119. 2 and 49 is 120 + 49 = 169. The gap between the groups does all the work." } },
  { id: "fraktur", title: "Read a page from 1561", reading: "nuremberg-1561", lead: "The letters look like another language. Most of it is only the typeface. Three tricks, and you can read the page about the sky battle.",
    rule: ["The letter that looks like an f without its bar is an s.", "K looks like an R with a curl. B and V love loops.", "Spelling was free. Creutz is Kreuz, Hymel is Himmel."],
    words: [
      { box: [12.2, 73.3, 4.2, 1.7], word: "Sonn", means: "Sun", wrong: ["Horn", "Bonn", "Wein"], hint: "The big S curls inwards like a wave." },
      { box: [22.2, 77.4, 4.2, 1.6], word: "Kugel", means: "ball", wrong: ["Regel", "Engel", "Vogel"], hint: "The first letter is K, even though it looks like an R." },
      { box: [40.6, 81.3, 4.3, 1.7], word: "Creutz", means: "cross", wrong: ["Teuffel", "Geist", "Eren"], hint: "Today the word is Kreuz." },
      { box: [28.8, 70.8, 7.4, 1.7], word: "Nürmberg", means: "Nuremberg, the city", wrong: ["Wittemberg", "Bamberg", "Heydelberg"], hint: "Look at the marks above the u." },
      { box: [60, 73.4, 4.8, 1.8], word: "Speer", means: "spear", wrong: ["Heer", "Stern", "Meer"], hint: "The big S again, then a p." },
    ],
    real: { box: [72, 74.9, 26.6, 1.8], q: "The printer asks what such signs mean, and answers. Who knows?", options: ["The Pope", "God alone", "The astronomers", "Nobody"], answer: 1, why: "“Was aber solche zeychen bedeuten / ist Gott allein wissent.” But what such signs mean, God alone knows." } },
  { id: "greek", title: "Numbers hidden in letters", reading: "antikythera", lead: "Ancient Greeks had no separate digits. Every letter was also a number. That is how a machine could carry the rhythm of a planet in three letters.",
    rule: ["Α to Θ are 1 to 9. Ι to Ϙ are 10 to 90. Ρ to Ω are 100 to 800.", "Write the largest first and add them all up.", "Ι is 10, so ΙΒ is 12."],
    num: { script: "greek", key: [1, 2, 5, 10, 40, 60, 100, 400], practise: [12, 15, 42, 65, 101, 142, 160, 405, 442, 462] },
    real: { script: { script: "greek", ns: [462] }, q: "This number stands on the cover of the machine, beside Venus. After how many years does Venus repeat its pattern?", options: ["62", "462", "442", "4,602"], answer: 1, why: "Υ is 400, Ξ is 60, Β is 2. In 462 years Venus completes 289 cycles, which gives 583.88 days each. We measure 583.92 today." } },
  { id: "maya", title: "Dots, bars and a shell", reading: "antikythera", lead: "The Maya wrote numbers of any size with three signs, and one of them was zero. They used them to follow Venus for generations.",
    rule: ["A dot is 1. A bar is 5. A shell is 0.", "One level holds 0 to 19.", "The level above counts twenties. Read from the top down."],
    num: { script: "maya", key: [1, 5, 0, 13], practise: [3, 7, 11, 16, 19, 20, 26, 45, 100, 260] },
    real: { script: { script: "maya", ns: [584] }, q: "Three levels now: ones, twenties, and four hundreds on top. This is how many days Venus takes to come back to the same place in our sky. How many?", options: ["584", "365", "260", "194"], answer: 0, why: "1 × 400 + 9 × 20 + 4 = 584. In their calendar books the Maya let the third level count 360 days instead, close to a year, so in the Dresden Codex the same number is 1, 11 and 4." } },
  { id: "plaque", title: "Read a message made for aliens", reading: "pioneer-plaque", lead: "In 1972 we wrote numbers for a reader who has never seen a finger. There are only two signs. If you can read this, you can read our address in space.",
    rule: ["A standing line is 1. A lying line is 0.", "Each place is worth double the one to its right: 1, 2, 4, 8, 16.", "Add up the places that hold a standing line."],
    num: { script: "plaque", key: [1, 2, 3, 4, 8, 16], practise: [5, 6, 9, 10, 12, 19, 21, 26, 39, 45] },
    real: { box: [53.5, 90.9, 7, 4.3], q: "These marks stand beside the third planet, and the first two lines touch. How far is it from the Sun, in tenths of Mercury's distance?", options: ["10", "19", "26", "39"], answer: 2, why: "16 + 8 + 2 = 26. That third planet is home. A reader anywhere could check it against the sky." } },
];
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id) ?? null;

/** A small seeded generator, so a round or a day always comes out the same. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle<T>(xs: T[], r: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export type Question = { n?: number; box?: NonNullable<Line["box"]>; options: string[]; answer: number; why: string };
/** One round: six numbers from easy to hard, or every word of a letter lesson. */
export function round(l: Lesson, seed: number): Question[] {
  const r = rng(seed * 97 + l.id.length);
  if (l.words) return shuffle(l.words, r).map((w) => { const options = shuffle([w.word, ...w.wrong], r); return { box: w.box, options, answer: options.indexOf(w.word), why: `${w.word} means ${w.means}. ${w.hint}` }; });
  const p = l.num!.practise;
  const picks = shuffle(p.map((_, i) => i), r).slice(0, 6).sort((a, b) => a - b).map((i) => p[i]);
  return picks.map((n) => {
    const near = shuffle([...new Set([n + 1, n - 1, n + 5, n + 10, n - 10, n * 2, n + 20].filter((x) => x > 0 && x !== n))], r).slice(0, 3);
    const options = shuffle([n, ...near], r).map((x) => x.toLocaleString("en-US"));
    return { n, options, answer: options.indexOf(n.toLocaleString("en-US")), why: explain(l.num!.script, n) };
  });
}
const plus = (xs: number[]) => xs.filter(Boolean).join(" + ");
export function explain(s: NumScript, n: number): string {
  if (s === "greek") { const vs = GREEK.filter(([, l]) => greekNumeral(n).includes(l)); return `${vs.map(([v, l]) => `${l} is ${v}`).join(", ")}. Together ${n}.`; }
  const base = s === "babylon" ? 60 : s === "maya" ? 20 : 2, d = digits(n, base);
  if (s === "plaque") return `${plus(d.map((x, i) => x * 2 ** (d.length - 1 - i)))} = ${n}.`;
  if (d.length === 1) return s === "babylon" ? `${Math.floor(n / 10)} corners and ${n % 10} wedges make ${n}.` : `${Math.floor(n / 5)} bars and ${n % 5} dots make ${n}.`;
  return `${d.map((x, i) => (d.length - 1 - i ? `${x} × ${base ** (d.length - 1 - i)}` : x)).join(" + ")} = ${n}.`;
}

// The daily cipher. Each line is copied from a page of the Reading Room (a test checks it), then every letter is
// replaced by one alien sign. Solving it uses the first tool of every real codebreaker: counting.
export const CIPHER_LINES: { text: string; reading: string }[] = [
  { text: "But what such signs mean, God alone knows", reading: "nuremberg-1561" },
  { text: "A large glowing object zoomed out of the sky", reading: "roswell-1947" },
  { text: "Everything fought hard for a good hour", reading: "nuremberg-1561" },
  { text: "The field has come into possession of a flying saucer", reading: "roswell-1947" },
  { text: "The tubes flew among each other as much as the balls did", reading: "nuremberg-1561" },
  { text: "It was seen in Nuremberg, in the city, outside the gate and in the country", reading: "nuremberg-1561" },
  { text: "After all this something like a black spear was seen", reading: "nuremberg-1561" },
  { text: "This is the only message on the page written by a person", reading: "wow-1977" },
  { text: "The balls that had been in the Sun flew out to those standing on both sides", reading: "nuremberg-1561" },
  { text: "The Sun and its planets. A small craft leaves the third one. That is us", reading: "pioneer-plaque" },
  { text: "Each line points from the Sun to a pulsar, a star that ticks like a clock", reading: "pioneer-plaque" },
  { text: "We despise these high signs and wonders of God", reading: "nuremberg-1561" },
  { text: "Most of them match no plant anyone can name with certainty", reading: "voynich" },
  { text: "As if it were all burning, and slowly faded on the ground in great smoke", reading: "nuremberg-1561" },
];
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export type Cipher = { day: number; words: number[][]; plain: string; reading: string; key: string };
/** The day's cipher: words as lists of sign numbers (0 to 25). key[sign] is the true letter. */
export function cipherFor(day: number): Cipher {
  const line = CIPHER_LINES[((day % CIPHER_LINES.length) + CIPHER_LINES.length) % CIPHER_LINES.length];
  const key = shuffle([...ABC], rng(day * 7919 + 11)).join("");
  const plain = line.text.toUpperCase().replace(/[^A-Z ]/g, "").replace(/ +/g, " ").trim();
  return { day, plain, key, reading: line.reading, words: plain.split(" ").map((w) => [...w].map((c) => key.indexOf(c))) };
}
export const plainOf = (id: string) => { const r = READINGS.find((x) => x.id === id); return (r?.lines ?? []).flatMap((l) => [l.en, l.src ?? ""]).join(" ").toUpperCase().replace(/[^A-Z ]/g, "").replace(/ +/g, " "); };
export const today = () => Math.floor(Date.now() / 86_400_000);
