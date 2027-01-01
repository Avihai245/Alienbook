import { test } from "node:test";
import assert from "node:assert/strict";
import { Pace, sharpest, steps } from "@/features/worlds/engine/pace";

const run = (p: Pace, s: number, secs: number) => { let n = 0; for (let t = 0; t < secs; t += s) if (p.frame(s)) n++; return n; };

test("the picture starts as sharp as the screen, within what a card can fill", () => {
  assert.equal(sharpest(1, 1920, 1080, true), 1);
  assert.equal(sharpest(3, 390, 844, false), 2);
  assert.equal(sharpest(2, 1440, 860, true), 2);
  const big = sharpest(2, 2560, 1440, true); assert.ok(big < 2 && big > 1.3);
  assert.equal(sharpest(1, 3840, 2160, true), 1);   // never under the screen's own dots
  for (const high of [true, false]) for (const b of [1, 1.35, 2]) { const l = steps(b, high); for (let i = 1; i < l.length; i++) assert.ok(l[i].ratio <= l[i - 1].ratio); assert.equal(l[0].ratio, b); assert.equal(l.at(-1)!.ratio, 0.85); }
});
test("stutter while a place loads costs no sharpness", () => {
  const p = new Pace(2, true); assert.equal(run(p, 0.06, 5.9), 0); assert.equal(run(p, 1 / 60, 30), 0); assert.equal(p.now.ratio, 2);
  p.settle(); assert.equal(run(p, 0.08, 5.9), 0); assert.equal(p.now.ratio, 2);
});
test("a slow device gives away a little at a time, and gets it back when it can keep up", () => {
  const p = new Pace(2, true); run(p, 1 / 60, 7); run(p, 0.04, 9); const low = p.now.ratio; assert.ok(low < 2);
  run(p, 1 / 60, 120); assert.equal(p.now.ratio, 2); assert.ok(p.now.bloom && p.now.mirror && p.now.shadows);
});
test("it does not keep going up and down", () => {
  const p = new Pace(2, false); run(p, 1 / 60, 7); let n = 0; for (let t = 0; t < 600;) { const s = p.now.ratio > 1.5 ? 0.034 : 1 / 60; t += s; if (p.frame(s)) n++; } assert.ok(n <= 12, `${n} changes in ten minutes`); assert.ok(p.now.ratio >= 1.25);
});
