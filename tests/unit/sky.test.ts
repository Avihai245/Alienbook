import { test } from "node:test";
import assert from "node:assert/strict";
import { moonPhase, nextMoon, nextTurning, phaseJde, seasonJde } from "@/features/sky/sky";

const near = (a: Date, iso: string, minutes: number) => assert.ok(Math.abs(a.getTime() - Date.parse(iso)) <= minutes * 60_000, `${a.toISOString()} vs ${iso}`);

test("Meeus worked examples come out to the digit", () => {
  assert.equal(phaseJde(-283, false).toFixed(5), "2443192.65118"); // new moon, 1977 Feb 18 (example 49.a)
  assert.equal(seasonJde(1962, 1).toFixed(5), "2437837.39245"); // June solstice 1962 (example 27.a)
});

test("published moon and season times", () => {
  near(nextMoon("full", new Date("2026-12-23T12:00:00Z")), "2026-12-24T01:28:00Z", 2);
  near(nextMoon("new", new Date("2026-12-23T12:00:00Z")), "2027-01-07T20:24:00Z", 3);
  const w = nextTurning(new Date("2026-12-01T00:00:00Z"));
  assert.equal(w.name, "Winter solstice");
  near(w.date, "2026-12-21T20:50:00Z", 3);
  assert.equal(nextTurning(new Date("2026-12-01T00:00:00Z"), true).name, "Summer solstice");
});

test("the moon is nearly full on the night of the full moon", () => {
  const p = moonPhase(new Date("2026-12-24T01:28:00Z"));
  assert.equal(p.name, "Full Moon");
  assert.ok(p.illumination > 0.99);
});
