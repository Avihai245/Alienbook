import { test } from "node:test";
import assert from "node:assert/strict";
import { STOPS, passing } from "@/features/landing/journey";

test("every stop of the journey has a source, and Record stops point at a real entry", () => {
  for (const s of STOPS) assert.match(s.href, /^https:\/\/|^\/atlas\/timeline\/.+/, s.when);
});

test("a stop is readable when it is here and gone once it has passed; the last one stays", () => {
  assert.deepEqual(passing(0), { scale: 1, opacity: 1 });
  assert.equal(passing(1).opacity, 0);
  assert.equal(passing(-0.5).opacity, 0);
  assert.deepEqual(passing(-0.5, true), { scale: 1, opacity: 1 });
  for (let d = -1; d < 1; d += 0.1) assert.ok(passing(d - 1).opacity + passing(d).opacity <= 1.01, "two stops never overlap");
});
