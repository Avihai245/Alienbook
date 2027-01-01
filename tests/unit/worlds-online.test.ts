import test from "node:test";
import assert from "node:assert/strict";
import { bodyOf, due, guess, joinSaves, pack, raceWord, unpack, type Where } from "../../src/features/worlds/online";
import { freshSave, readSave } from "../../src/features/worlds/data";
import { SPECIES_FAMILIES } from "../../src/features/species/species";

const at: Where = { how: "car", x: 10.04, y: 0, z: -20, yaw: 1, vx: 10, vy: 0, vz: 0, look: "one", color: "#c8102e", air: false, fly: false };

test("every lineage on Alienbook has a body in the game", () => {
  for (const f of SPECIES_FAMILIES) for (const k of f.members) assert.ok(bodyOf(k), k);
  assert.equal(bodyOf("toString"), null); assert.equal(bodyOf(null), null);
});
test("a place survives the trip, and nonsense does not", () => {
  assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(at)))), { ...at, x: 10 });
  const p = pack(at); for (const [i, v] of [[0, 9], [1, 1e9], [1, null], [5, 9999], [8, "bicycle"], [8, "constructor"], [9, "red"]] as [number, unknown][]) { const q = [...p]; q[i] = v; assert.equal(unpack(q), null, `${i} ${String(v)}`); }
  assert.equal(unpack("x"), null); assert.equal(unpack([]), null);
});
test("the way goes on for a moment, then stops", () => { assert.equal(guess(at, 1).x, 20.04); assert.equal(guess(at, 60).x, guess(at, 1.5).x); });
test("words are only sent when they are needed", () => {
  assert.ok(due(null, 0, at, 9)); const on = { ...at, x: at.x + 5 };
  assert.equal(due(at, 0.5, on, 9), false); assert.ok(due(at, 0.5, { ...on, x: on.x + 2 }, 9)); assert.equal(due(at, 0.2, { ...on, x: 90 }, 9), false);
  assert.equal(due(at, 0.5, { ...at, x: at.x + 50 }, 5000), false); assert.ok(due(at, 13, at, 5000)); assert.ok(due(at, 0, { ...at, how: "foot", look: "grey" }, 9));
});
test("an invitation to race names a real track", () => { assert.ok(raceWord(["ask", "abc", "strip", 0])); assert.equal(raceWord(["ask", "abc", "moon", 0]), null); assert.equal(raceWord(["pay", "abc", "strip", 0]), null); });
test("two games become one", () => {
  const here = { ...freshSave(), dust: 500, races: { strip: 90 }, found: ["earth/wheel"] }, kept = { ...freshSave(), dust: 900, races: { strip: 95, bay: 120 }, found: ["earth/sign"] };
  const j = joinSaves(here, kept, true); assert.equal(j.dust, 900); assert.deepEqual(j.races, { strip: 90, bay: 120 }); assert.equal(j.found.length, 2);
  assert.equal(joinSaves(here, null, true).dust, 500); assert.equal(joinSaves(here, null, false).dust, 0); assert.equal(joinSaves(here, kept, false).dust, 900);
});
test("where you wake up is read back, or dropped", () => {
  const lives = { lot: 3, world: "earth" as const, x: 1, z: 2 }; assert.deepEqual(readSave(JSON.stringify({ ...freshSave(), lives })).lives, lives); assert.equal(readSave(JSON.stringify({ ...freshSave(), lives: { lot: "3" } })).lives, null);
});
