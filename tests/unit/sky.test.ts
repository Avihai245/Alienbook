import { test } from "node:test";
import assert from "node:assert/strict";
import { moonPhase, nextMoon, nextTurning } from "@/features/sky/sky";

test("moon phase matches known dates within a day", () => {
  // Full moon 2024-01-25 17:54 UTC; new moon 2024-02-09 22:59 UTC.
  assert.ok(moonPhase(new Date(Date.UTC(2024, 0, 25, 18))).illumination > 0.97);
  assert.ok(moonPhase(new Date(Date.UTC(2024, 1, 9, 23))).illumination < 0.03);
  const nf = nextMoon("full", new Date(Date.UTC(2024, 0, 20)));
  assert.ok(Math.abs(nf.getTime() - Date.UTC(2024, 0, 25, 18)) < 86_400_000 * 1.2);
});

test("next turning point", () => {
  const t = nextTurning(new Date(Date.UTC(2026, 11, 6)));
  assert.equal(t.name, "Winter solstice");
  assert.equal(t.date.getUTCDate(), 21);
});
