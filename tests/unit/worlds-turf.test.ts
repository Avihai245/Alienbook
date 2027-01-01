import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BEINGS } from "@/features/worlds/data";
import { DAY_MAX, GOAL, HOODS, heldLine, hoodAt, readWeek, weekEnds } from "@/features/worlds/turf";

test("the server knows the same neighborhoods, beings, goal and limit as the game", () => {
  const q = readFileSync("supabase/migrations/20270102100000_world_week.sql", "utf8"); for (const h of HOODS) assert.ok(q.includes(`'${h.key}'`), h.key); for (const b of BEINGS) assert.ok(q.includes(`'${b.key}'`), b.key);
  assert.ok(q.includes(`>= ${GOAL} `)); assert.ok(q.includes(`room := ${DAY_MAX} - had`));
});
test("you are in the nearest neighborhood, and outside the cities in one of its own", () => { assert.equal(hoodAt("earth", 10, 100).key, "strip"); assert.equal(hoodAt("newyork", 10, 0).key, "timessquare"); assert.equal(hoodAt("moon", 0, 0).key, "beyond"); assert.equal(hoodAt(null, 0, 0).key, "beyond"); });
test("a week is read carefully", () => {
  const w = readWeek({ week: "2026-12-28", total: 12, mine: 3, hoods: { strip: { being: "mantis", points: 9, next: "grey", behind: 4 }, desert: { being: "dragon", points: 5 }, moon: { being: "grey", points: 1 } }, floors: [{ week: "2026-12-21", total: 600 }, { week: "x" }] })!;
  assert.deepEqual(Object.keys(w.hoods), ["strip"]); assert.equal(w.floors.length, 1); assert.match(heldLine(w, "strip", "mantis"), /^Yours/); assert.match(heldLine(w, "strip", "grey"), /^Held by Mantis, 9/); assert.match(heldLine(w, "desert", "grey"), /Nobody/);
  assert.equal(readWeek(null), null); assert.equal(readWeek({ week: "now" }), null); assert.equal(new Date(weekEnds("2026-12-28")).toISOString().slice(0, 10), "2027-01-04");
});
