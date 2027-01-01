import assert from "node:assert/strict";
import { test } from "node:test";
import { PIECES, SET_PAY, aim, fullSets, piecesOf, readKept, readWant, wishes } from "@/features/worlds/collect";
import { WORLD_KEYS, freshSave, readSave } from "@/features/worlds/data";
import { beads } from "@/features/worlds/engine/trail";
import { around, bend, driveOn, flyTo, through } from "@/features/worlds/engine/pilot";
import { findSpots, holes, legs, readTrip, spots, spotsOf, tripTo, type Here } from "@/features/worlds/route";
import { joinSaves } from "@/features/worlds/online";
import { existsSync } from "node:fs";

const home: Here = { mode: "foot", world: "earth", galaxy: "milkyway", cleared: false, ship: false };
test("there is a way to every place on every world", () => {
  for (const w of WORLD_KEYS) { assert.ok(spotsOf(w).length >= 2, w); assert.ok(spotsOf(w).some((s) => s.at === "stand"), w); }
  for (const s of spots()) { const l = legs(home, tripTo(s.w, s.at)); assert.ok(l.length > 0); assert.equal(new Set(l).size, l.length, s.label); assert.match(l.at(-1)!, /^Go to /); }
});
test("the steps to another galaxy go up, through every black hole between, and down", () => {
  assert.deepEqual(legs(home, tripTo("veya", "circle")), ["Call your ship and get in", "Fly straight up to space", "Fly into the black hole, to Andromeda", "Land on Veya", "Go to the circle of lights"]);
  assert.equal(holes("milkyway", "milkyway"), 0); assert.equal(holes("andromeda", "milkyway"), 2);
  const back = legs({ ...home, world: "draxis", galaxy: "pinwheel" }, tripTo("newyork")); assert.ok(back.includes("Pass the gate of Earth")); assert.equal(back.at(-1), "Land in New York");
});
test("a place is found by any part of its name or its world", () => {
  assert.equal(findSpots("times sq")[0].at, "squareCard"); assert.equal(findSpots("MARS")[0].w, "mars"); assert.ok(findSpots("bridge").length >= 2); assert.deepEqual(findSpots("  "), []); assert.deepEqual(findSpots("zzqq"), []);
});
test("a trip, a collection and a wish survive a save, and what does not fit is dropped", () => {
  const s = { ...freshSave("grey"), kept: ["earth-dice", "mars-face"], want: "earth-neon", trip: tripTo("mars", "colony") }, r = readSave(JSON.stringify(s)); assert.deepEqual([r.kept, r.want, r.trip], [s.kept, s.want, s.trip]);
  assert.deepEqual(readKept(["earth-dice", "earth-dice", "gold"]), ["earth-dice"]); assert.equal(readWant("gold"), null); assert.equal(readTrip({ w: "pluto" }), null); assert.equal(readTrip({ w: "mars", at: "nowhere" }), null); assert.deepEqual(readTrip({ w: "earth", x: 5, z: 9, label: "Here" }), { w: "earth", x: 5, z: 9, label: "Here" });
  assert.deepEqual(joinSaves({ ...freshSave(), kept: ["earth-dice"] }, { ...freshSave(), kept: ["mars-face"] }, true).kept.slice().sort(), ["earth-dice", "mars-face"]);
});
test("three pieces for every world, each with a picture, and a set that pays back", () => {
  assert.equal(PIECES.length, WORLD_KEYS.length * 3); assert.equal(new Set(PIECES.map((p) => p.key)).size, PIECES.length);
  for (const w of WORLD_KEYS) { assert.equal(piecesOf(w).length, 3); assert.ok(piecesOf(w).reduce((n, p) => n + p.price, 0) > SET_PAY); } for (const p of PIECES) assert.ok(existsSync(`public/games/worlds/pieces/${p.key}.webp`), p.key);
  assert.deepEqual(fullSets(piecesOf("moon").map((p) => p.key)), ["moon"]); assert.deepEqual(fullSets(["moon-rock"]), []);
});
test("you save for what you chose, or else for something from where you are", () => {
  const s = freshSave(), now = new Date(Date.UTC(2027, 0, 1)), none = () => false; assert.equal(aim({ ...s, want: "draxis-crown" }, now, none, "earth")!.id, "draxis-crown"); assert.ok(aim(s, now, none, "moon")!.id.startsWith("moon-"));
  const all = PIECES.map((p) => p.key), l = wishes({ ...s, kept: all }, now, none); assert.ok(l.length > 0 && l.every((w) => "tab" in w.where)); assert.equal(aim({ ...s, kept: all, want: "moon-rock" }, now, none, "moon")!.id, l[0].id);
});
test("the autopilot flies over what is in the way, and comes down when it is there", () => {
  const up = flyTo({ x: 0, y: 20, z: 0 }, { x: 0, y: 0, z: 900 }, 40, 160, 0); assert.ok(up.pitch > 0.5 && up.stick.y === 1 && Math.abs(up.yaw!) < 1e-9); const over = flyTo({ x: 0, y: 60, z: 898 }, { x: 0, y: 0, z: 900 }, 6, 0, 0); assert.ok(over.stick.down && !over.there); assert.ok(flyTo({ x: 0, y: 13, z: 898 }, { x: 0, y: 0, z: 900 }, 4, 0, 0).there);
  const q = around({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, [{ c: { x: 0, y: 0, z: 50 }, r: 10 }]); assert.ok(Math.hypot(q.x, q.y) > 12); assert.deepEqual(around({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 100 }, [{ c: { x: 60, y: 0, z: 50 }, r: 10 }]), { x: 0, y: 0, z: 100 });
  assert.ok(Math.abs(bend(3.1, -3.1) - (Math.PI * 2 - 6.2)) < 1e-9);
});
test("the gate is taken from its open side, straight through the middle", () => {
  for (const open of [1, -1] as const) { const wrong = through({ x: 5, y: 0, z: -60 * open }, open); assert.equal(wrong.lined, false); assert.ok(wrong.to.z * open > 0); let p = { x: 24, y: -10, z: 100 * open }, hit = 99; for (let i = 0; i < 400 && p.z * open > 0; i++) { const g = through(p, open); assert.ok(g.lined); const d = Math.hypot(g.to.x - p.x, g.to.y - p.y, g.to.z - p.z); p = { x: p.x + (g.to.x - p.x) / d, y: p.y + (g.to.y - p.y) / d, z: p.z + (g.to.z - p.z) / d }; hit = Math.hypot(p.x, p.y); } assert.ok(hit < 12, String(hit)); }
});
test("the car keeps right, slows for a corner and for its goal, and stops for somebody", () => {
  const me = { x: 0, z: 0, yaw: 0, v: 15 }, far = [{ x: 0, z: 0 }, { x: 0, z: 400 }], go = driveOn(me, far, [], 2.1); assert.ok(go.stick.y > 0 && go.want > 20);
  const corner = driveOn(me, [{ x: 0, z: 0 }, { x: 0, z: 14 }, { x: 80, z: 14 }], [], 2.1); assert.ok(corner.want < 15); const stop = driveOn({ ...me, v: 6 }, far, [{ x: 0, z: 7, v: 0, r: 0.5 }], 2.1); assert.ok(stop.behind && stop.stick.y < 0); assert.ok(driveOn(me, far, [], 2.1, 10).want < 5);
});
test("the arrows lie along the way, evenly", () => {
  const l = beads([{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, { x: 10, y: 0, z: 10 }], 2, 4, 30); assert.equal(l.length, 5); assert.deepEqual([l[0].p.z, l[1].p.z], [2, 6]); assert.ok(Math.abs(l[2].p.z - 10) < 1e-9); assert.ok(l[4].d.x > 0.99);
});
