import { test } from "node:test";
import assert from "node:assert/strict";
import { gameOf, ownPath, playUrl } from "@/features/guides/guides";
import { fitLines } from "@/features/worlds/engine/fit";

test("a post from a game leads back to that game, and no other page is called one", () => {
  assert.equal(gameOf(ownPath(playUrl("/every-world"))), "Every World");
  assert.equal(gameOf(ownPath(playUrl("/street-race"))), "Street Race");
  assert.equal(gameOf(ownPath(playUrl("/star-race"))), "Star Race");
  for (const p of ["/feed", "/constructor", "/every-world/x"]) assert.equal(gameOf(p), null);
  assert.equal(gameOf(ownPath("https://example.com/every-world")), null);
});
test("a headline keeps every word and fits its screen", () => {
  const size = (f: number) => (t: string) => t.length * f * 0.55, text = "Second test headline, a little longer, about new telescope pictures of a distant moon and what they show";
  const r = fitLines(text, 452, 370, size);
  assert.equal(r.lines.join(" "), text);
  for (const l of r.lines) assert.ok(size(r.f)(l) <= 452);
  assert.ok(r.lines.length * r.f * 1.08 <= 370);
  assert.equal(fitLines("x".repeat(200), 452, 370, size).f, 28);   // ends, even when nothing fits
});
