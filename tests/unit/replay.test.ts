import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX, NEXT, turn } from "@/features/replay/segments";
import { playOf, readFrom } from "@/features/challenge/play";
import { challengePath } from "@/features/challenge/challenge";
import { roundText } from "@/features/replay/round";
import { playUrl } from "@/features/guides/guides";
import { GAMES, GAME_BY_KEY } from "@/features/extras/games/catalog";

const ID = "0b8f7c1e-1111-4222-8333-123456789abc";
test("whenever a round ends, its film has the ending and is 10 to 30 seconds long", () => {
  let runs: number[] = [0];
  for (let t = 0; t < 400; t += 0.1) {
    const todo = turn(runs.map((a) => t - a));
    if (todo === "open") runs.push(t); else if (todo === "drop") runs = runs.slice(1);
    const age = t - runs[0];
    assert.ok(runs.length <= 2 && age <= MAX + 0.2, `${t}`); if (t > NEXT) assert.ok(age >= MAX - NEXT - 0.2, `${t}: ${age}`);
  }
});
test("a post made in any game leads back to that game, with the score to beat", () => {
  for (const g of GAMES) { const s = g.key === "match" ? 12 : 5, p = playOf(playUrl(challengePath(g, s)), ID); assert.equal(p?.href, `/challenge/${g.key}/${s}?from=${ID}`, g.key); assert.ok(p!.label.startsWith("Beat ") && p!.label.endsWith(g.name)); }
  assert.equal(playOf("https://alienbook.io/every-world")?.label, "Play Every World");
});
test("other links and impossible scores get no play button", () => {
  for (const l of [null, "https://evil.io/challenge/snake/50", "https://alienbook.io/challenge/signal/31", "https://alienbook.io/challenge/nope/3", "https://alienbook.io/feed", "x"]) assert.equal(playOf(l, ID), null, String(l));
});
test("only a real post id is taken from the address", () => { assert.equal(readFrom(ID), ID); for (const b of ["1", `${ID}'`, [ID], undefined, null]) assert.equal(readFrom(b as string), undefined); });
test("the first words follow the result", () => {
  const g = GAME_BY_KEY.get("snake")!;
  assert.equal(roundText(g, 120, true), "I beat it: 120 pts in Serpent Grid. Your turn."); assert.match(roundText(g, 120, false), /Can you beat me\?$/);
});
