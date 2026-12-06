import { test } from "node:test";
import assert from "node:assert/strict";
import { lineageOfDay, nextStreak, onThisDay } from "@/features/daily/daily";

test("lineage of the day changes daily and is stable within a day", () => {
  const a = lineageOfDay(new Date(2026, 11, 6, 9)), b = lineageOfDay(new Date(2026, 11, 6, 23)), c = lineageOfDay(new Date(2026, 11, 7, 9));
  assert.equal(a.key, b.key); assert.notEqual(a.key, c.key);
});
test("on this day finds an exact anniversary", () => {
  const r = onThisDay(new Date(2027, 5, 24));
  assert.equal(r.event.year, 1947); assert.equal(r.days, 0); assert.equal(r.years, 80);
});
test("streak extends on consecutive days and resets after a gap", () => {
  let s = nextStreak(null, new Date(2026, 11, 6));
  s = nextStreak(s, new Date(2026, 11, 6)); assert.equal(s.count, 1);
  s = nextStreak(s, new Date(2026, 11, 7)); assert.equal(s.count, 2);
  s = nextStreak(s, new Date(2026, 11, 10)); assert.equal(s.count, 1); assert.equal(s.best, 2);
});
