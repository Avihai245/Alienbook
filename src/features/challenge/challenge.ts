// "Beat my score": a link that opens the same game with a score to beat, playable at once and without an account.
// The score sits in the link, so the page says "a friend" and never names a member: nobody can be quoted falsely.
import { formatScore, type GameEntry } from "@/features/extras/games/catalog";
import { siteUrl } from "@/lib/site";

/** The most a game can give, for the ones that say so ("of 30"). */
const cap = (g: GameEntry) => (g.unit.startsWith("of ") ? Number(g.unit.slice(3)) : 1_000_000);
const floor = (g: GameEntry) => (g.key === "match" ? 6 : 1);
export const canChallenge = (g: GameEntry, score: number) => Number.isInteger(score) && score >= floor(g) && score <= cap(g);
export function readScore(g: GameEntry, v: string): number | null { const n = /^\d{1,7}$/.test(v) ? Number(v) : NaN; return canChallenge(g, n) ? n : null; }
export const beats = (g: GameEntry, score: number, target: number) => (g.lowerIsBetter ? score < target : score > target);
export const challengePath = (g: GameEntry, score: number) => `/challenge/${g.key}/${score}`;
export const challengeUrl = (g: GameEntry, score: number) => `${siteUrl()}${challengePath(g, score)}`;
export const challengeText = (g: GameEntry, score: number) => `I got ${formatScore(g, score)} in ${g.name}. Can you beat me?`;
