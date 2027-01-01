// What the tradition says, in plain words: today's Moon for each sign, and how two skies fit. Fixed rules, so the same
// sky always gives the same answer. Nothing is random and nothing is invented about the person.
import { SIGNS, indexOf, type Sign } from "./signs";
import type { Three } from "./chart";

/** Where the Moon is, counted from your sign: 1 is your own sign. The old idea of twelve "houses". */
export const houseOf = (you: Sign, moon: Sign) => ((indexOf(moon.key) - indexOf(you.key) + 12) % 12) + 1;
const TODAY: [theme: string, say: string][] = [
  ["You", "The Moon is in your own sign. Your feelings sit close to the surface today. Put yourself first once, without a speech about it."],
  ["Money and comfort", "A good day to look at what you have, and what it is worth to you. Cook something slow. Leave the big purchase until tomorrow."],
  ["Talk", "Messages, errands, a neighbour, a brother or sister. Say the small thing you have been meaning to say."],
  ["Home", "Your battery is at home today. Call someone who knew you as a child. Let one plan go."],
  ["Play", "Make something, flirt, dance in the kitchen. Today rewards what you do for no reason."],
  ["Body and work", "Tidy one corner. Drink water. The small routine you drop is the one you miss most."],
  ["The two of you", "The Moon is opposite your sign, so other people are your mirror today. Listen one minute longer than you want to."],
  ["What is under it", "Something you avoided would like a word. You don't have to solve it. Just name it."],
  ["Far away", "Plan a trip, read something foreign, ask a big question. Your usual streets feel small today."],
  ["Work and name", "People are looking at what you do. Finish one thing in public."],
  ["Friends", "Your people are your luck today. Answer the group chat. Say yes to the invitation."],
  ["Rest", "The Moon is in the sign just before yours: the quiet before your own days. Sleep early. Keep your secrets."],
];
export const today = (you: Sign, moon: Sign) => { const house = houseOf(you, moon), [theme, say] = TODAY[house - 1]; return { house, theme, say }; };

/** One line for the phase, by the share that is lit and whether it grows. */
export const phaseLine = (lit: number, waxing: boolean) => lit < 0.03 ? "New Moon. By tradition, a night to begin something and tell no one." : lit > 0.97 ? "Full Moon. By tradition, a night to finish, to celebrate and to let go." : waxing ? "The Moon is growing. By tradition, a time to add and to build." : "The Moon is shrinking. By tradition, a time to clear out and to rest.";

const PTS = [88, 62, 84, 58, 97, 54, 82];
const gapOf = (a: Sign, b: Sign) => { const d = Math.abs(indexOf(a.key) - indexOf(b.key)); return Math.min(d, 12 - d); };
const SUNS: ((a: string, b: string) => string)[] = [
  (a) => `Two of the same. You need no explanation from each other, and you will argue about the same things, because you are both ${a}.`,
  (a, b) => `${a} and ${b} are next-door neighbours in the sky, and like neighbours you live differently. One has just what the other lacks.`,
  (a, b) => `${a} and ${b} help each other without trying. This is a friendship first, whatever else it is.`,
  (a, b) => `${a} and ${b} pull in different directions. There are sparks, and there is growth. It is rarely boring.`,
  (a, b) => a === b ? "" : `${a} and ${b} share an element, so you move at the same speed. Things simply flow.`,
  (a, b) => `${a} and ${b} speak different languages. It takes curiosity, and it can be the one you learn most from.`,
  (a, b) => `${a} and ${b} face each other across the whole sky. Opposites: you see in the other what you forgot in yourself.`,
];
const MOONS = [
  "Your Moons are in the same sign. You get upset, and comforted, by the same things.",
  "Your Moons are side by side. You feel at slightly different speeds. Ask before you assume.",
  "Your Moons are friends. It is easy to be tired in front of each other.",
  "Your Moons are at right angles. What calms one can worry the other. Say it out loud.",
  "Your Moons share an element. You can sit in silence and both enjoy it.",
  "Your Moons have little in common. Learn each other's signs of a bad day.",
  "Your Moons are opposite. One reaches out when the other steps back. Take turns.",
];
export type Match = { score: number; word: string; lines: { title: string; say: string }[] };
/** How two skies fit by the old rules: the angles between Suns, Moons and rising signs. The same whichever of the two comes first. */
export function match(a: Three, b: Three): Match {
  const parts: [number, number][] = [], add = (x: Sign | null, y: Sign | null, w: number) => { if (x && y) parts.push([PTS[gapOf(x, y)], w]); };
  add(a.sun, b.sun, 3); add(a.moon, b.moon, 3); add(a.sun, b.moon, 2); add(a.moon, b.sun, 2); add(a.rising, b.rising, 1);
  const score = Math.round(parts.reduce((t, [p, w]) => t + p * w, 0) / parts.reduce((t, [, w]) => t + w, 0));
  const word = score >= 88 ? "Written in the stars" : score >= 78 ? "An easy orbit" : score >= 70 ? "A good pull" : score >= 62 ? "Sparks fly" : "Two different worlds";
  const lines = [{ title: `Sun: ${a.sun.name} and ${b.sun.name}`, say: SUNS[gapOf(a.sun, b.sun)](a.sun.name, b.sun.name) }];
  if (a.moon && b.moon) lines.push({ title: `Moon: ${a.moon.name} and ${b.moon.name}`, say: MOONS[gapOf(a.moon, b.moon)] });
  const cross = a.moon?.key === b.sun.key ? [b.sun.name] : b.moon?.key === a.sun.key ? [a.sun.name] : null;
  if (cross) lines.push({ title: "One's Sun is the other's Moon", say: `Both fall in ${cross[0]}. Tradition calls this one of the strongest ties two people can have.` });
  return { score, word, lines };
}
/** Signs that fit best with this one: the other two of its element, then the two that stand two signs away. */
export const bestWith = (s: Sign): Sign[] => { const i = indexOf(s.key); return [4, 8, 2, 10].map((d) => SIGNS[(i + d) % 12]); };
