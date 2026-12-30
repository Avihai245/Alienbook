import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { beats, canChallenge, readScore } from "@/features/challenge/challenge";
import { GAMES, GAME_BY_KEY } from "@/features/extras/games/catalog";
import { withInvite } from "@/features/auth/links";
import { spots } from "@/features/extras/invite/constellation";
import { cardText } from "@/features/share/cardText";

const g = (k: string) => GAME_BY_KEY.get(k)!;
test("a challenge only takes a score the game can give", () => {
  assert.equal(readScore(g("signal"), "30"), 30); assert.equal(readScore(g("signal"), "31"), null);
  for (const bad of ["0", "-4", "1e5", "12.5", "99999999", "abc", ""]) assert.equal(readScore(g("snake"), bad), null, bad);
  assert.equal(canChallenge(g("match"), 3), false);
});
test("beating a score follows the game: fewer moves win in Lineage Match", () => {
  assert.ok(beats(g("match"), 10, 12)); assert.ok(!beats(g("match"), 12, 12)); assert.ok(beats(g("snake"), 13, 12)); assert.ok(!beats(g("snake"), 12, 12));
});
test("every game has a picture for its challenge card", () => { for (const x of GAMES) assert.ok(existsSync(`src/assets/og/games/${x.key}.jpg`), x.key); });
test("share cards never draw text their font cannot set", () => {
  assert.equal(cardText("Look up 👽 tonight https://x.y/z"), "Look up tonight"); assert.equal(cardText("Café “Zoë”"), "Café “Zoë”");
  assert.equal(cardText("שלום לכולם"), ""); assert.equal(cardText("你好"), ""); assert.equal(cardText(null), "");
});
test("a constellation grows without moving the stars already in it, and nobody overlaps", () => {
  const small = spots(9), more = spots(12);
  small.forEach((s, i) => assert.deepEqual(s, more[i]));
  for (const n of [1, 12, 50]) { const all = spots(n); all.forEach((s, i) => { assert.ok(Math.hypot(s.x, s.y) <= 1 && s.from < i); all.slice(0, i).forEach((q) => assert.ok(Math.hypot(q.x - s.x, q.y - s.y) > 0.08, `${n}: ${i}`)); }); }
});
test("a shared link carries the invite code and keeps what was on it", () => {
  assert.equal(withInvite("https://a.io/games?game=echo", "x1"), "https://a.io/games?game=echo&ref=x1"); assert.equal(withInvite("https://a.io/p", null), "https://a.io/p");
});
