import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivalFrame, onRing } from "@/features/discovery/arrivalScene";

test("the planet starts far away and settles in orbit inside the hero", () => {
  for (const [w, h] of [[375, 560], [600, 800], [1200, 900]]) {
    const start = arrivalFrame(w, h, 0), end = arrivalFrame(w, h, 10);
    assert.ok(start.r < end.r * 0.1);
    assert.equal(start.speed, 1); assert.equal(end.speed, 0);
    assert.equal(end.approach, 1); assert.equal(end.dawn, 1); assert.equal(end.reveal, 1);
    assert.ok(end.cx - end.r > 0 && end.cx + end.r < w, "planet fits the width");
    assert.ok(end.cy + end.r < h * 0.6, "planet leaves room for the words");
  }
});

test("beings on the ring stay inside the hero and pass behind the planet", () => {
  const f = arrivalFrame(375, 560, 10);
  for (let i = 0; i < 64; i++) {
    const p = onRing(f, (i / 64) * Math.PI * 2);
    assert.ok(p.x > -30 && p.x < 405, `x ${p.x}`);
    assert.ok(p.depth >= 0 && p.depth <= 1);
  }
  assert.equal(onRing(f, Math.PI / 2).front, true);
  assert.equal(onRing(f, -Math.PI / 2).front, false);
});
