import assert from "node:assert/strict";
import test from "node:test";
import { freshSave, readSave } from "@/features/worlds/data";
import { shipOf } from "@/features/worlds/economy";
import { joinSaves } from "@/features/worlds/online";
import { ARMS, BASES, LOOT, readLoot, readRaid, takeOut } from "@/features/worlds/raids";
import { tripTo } from "@/features/worlds/route";

test("everything can be taken somewhere, and every base is on the map", () => {
  for (const l of LOOT) assert.ok(BASES.some((b) => b.has.includes(l.key)), l.key); for (const a of ARMS) assert.ok(LOOT.some((l) => l.key === a.key)); for (const b of BASES) assert.equal(tripTo(b.w, b.at).at, b.at); assert.equal(shipOf("jet").price, 0);
});
test("a thing pays once a day, counts once ever, and all six pay once", () => {
  let loot = [] as ReturnType<typeof readLoot>, raid = readRaid(null); const a = takeOut("pulse", loot, raid, "2027-01-02"); assert.deepEqual([a.pay, a.first, a.all], [600, true, false]); const b = takeOut("pulse", a.loot, a.raid, "2027-01-02"); assert.deepEqual([b.pay, b.first], [0, false]); assert.equal(takeOut("pulse", b.loot, b.raid, "2027-01-03").pay, 600);
  let all = 0; for (const l of [...LOOT, ...LOOT]) { const q = takeOut(l.key, loot, raid, "2027-01-02"); loot = q.loot; raid = q.raid; if (q.all) all++; } assert.equal(all, 1); assert.equal(loot.length, LOOT.length);
});
test("what you took survives a save and two devices, and nonsense is dropped", () => {
  const s = { ...freshSave(), loot: readLoot(["jet", "pulse"]), raid: { day: "2027-01-02", got: readLoot(["jet"]) } }, r = readSave(JSON.stringify(s)); assert.deepEqual([r.loot, r.raid], [s.loot, s.raid]); assert.deepEqual(readLoot(["bomb", 4]), []); assert.deepEqual(readRaid({ day: "x" }), { day: "", got: [] });
  assert.deepEqual(joinSaves(s, { ...freshSave(), loot: readLoot(["tank"]) }, true).loot, ["pulse", "tank", "jet"]);
});
