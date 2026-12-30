import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_AIM, DWELL_MAX, DWELL_MIN, dateDraft, recommend, stepDwell } from "../../src/features/neuro/calibrate";

test("a steady cursor gets a quick hold and normal controls", () => {
  assert.deepEqual(recommend(Array(6).fill({ error: 8, misses: 0 })), { large: false, reach: 12, dwellMs: 800 });
});
test("a drifting cursor gets larger controls, more reach and a longer hold", () => {
  const r = recommend(Array(6).fill({ error: 40, misses: 2 }));
  assert.equal(r.large, true); assert.equal(r.dwellMs, 1600); assert.equal(r.reach, 40);
});
test("one bad target does not decide the result", () => {
  assert.equal(recommend([...Array(5).fill({ error: 6, misses: 0 }), { error: 90, misses: 1 }]).large, false);
});
test("no test, standard settings", () => assert.deepEqual(recommend([]), DEFAULT_AIM));
test("hold time stays in range", () => { assert.equal(stepDwell(DWELL_MIN, -1), DWELL_MIN); assert.equal(stepDwell(DWELL_MAX, 1), DWELL_MAX); assert.equal(stepDwell(1000, 1), 1200); });
test("dates build up digit by digit", () => { assert.equal(dateDraft("1990"), "1990"); assert.equal(dateDraft("199005"), "1990-05"); assert.equal(dateDraft("1990-05-179"), "1990-05-17"); });
