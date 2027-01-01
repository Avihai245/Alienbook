import assert from "node:assert/strict";
import { test } from "node:test";
import { freshSave, readSave } from "@/features/worlds/data";
import { EDITIONS, KEEPABLE, MAX_CARS, MOTOR, DRIVE, PLOT, ROOMS, STEPS, TYRES, baysOf, editionCar, editionDays, editionNow, editionOf, padsOf, readCars, readRooms, readWork, tuned, worked } from "@/features/worlds/estate";
import { GARAGE } from "@/features/worlds/garage";

test("everybody starts with the house and an Alienbook ONE, and an old save gets them too", () => {
  for (const s of [freshSave(), readSave(null), readSave(JSON.stringify({ v: 4, dust: 900, credits: 40 }))]) { assert.deepEqual(s.rooms, []); assert.equal(s.cars.length, 1); assert.equal(s.cars[0].look, "one"); assert.equal(s.car, 0); assert.equal(s.at, null); }
});
test("what you keep at home survives a save, and what does not fit is dropped", () => {
  const s = { ...freshSave("nordic"), rooms: ["pool" as const, "deck" as const], cars: [editionCar(EDITIONS[2]), { look: "coupe" as const, paint: "#0f3bd6", motor: 2, tyres: 1 }], car: 1, work: { tictac: { drive: 2, hull: 1, light: "#6ad8ff" } }, at: { w: "mars" as const, x: 5, y: 1, z: -9, yaw: 0.4 } }, r = readSave(JSON.stringify(s));
  assert.deepEqual([r.rooms, r.cars, r.car, r.work, r.at], [s.rooms, s.cars, s.car, s.work, s.at]);
  const bad = readSave(JSON.stringify({ ...s, rooms: ["pool", "castle"], cars: [{ look: "bus", paint: "#ffffff" }, { look: "mini", paint: "red", motor: 99, tyres: -4, rims: "gold", wing: "toString", edition: "nope" }], car: 7, work: { tictac: { drive: 50, hull: "x" }, tank: { drive: 1 } }, at: { w: "pluto", x: 1, y: 1, z: 1, yaw: 0 } }));
  assert.deepEqual(bad.rooms, ["pool"]); assert.deepEqual(bad.cars, [{ look: "mini", paint: "#8a8f96", motor: STEPS, tyres: 0 }]); assert.equal(bad.car, 0); assert.deepEqual(bad.work, { tictac: { drive: STEPS, hull: 0 } }); assert.equal(bad.at, null);
  assert.equal(readCars([]).length, 1); assert.equal(readCars(Array.from({ length: 40 }, () => ({ look: "mini", paint: "#ffffff" }))).length, MAX_CARS); assert.deepEqual(readRooms("pool"), []); assert.deepEqual(readWork(null, ["a"]), {});
});
test("every month has its own edition, and the days until the next one are right", () => {
  assert.deepEqual(EDITIONS.map((e) => e.month), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); assert.equal(new Set(EDITIONS.map((e) => e.key)).size, 12);
  const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]; for (const e of EDITIONS) { assert.ok(e.when.startsWith(names[e.month]), e.key); assert.equal(editionOf(editionCar(e).edition), e); }
  assert.equal(editionNow(new Date("2027-07-31T23:59:00Z")).key, "roswell"); assert.equal(editionNow(new Date("2027-08-01T00:00:00Z")).key, "hopkinsville"); assert.equal(editionDays(new Date("2027-01-01T00:00:00Z")), 31); assert.equal(editionDays(new Date("2027-12-31T20:00:00Z")), 1);
});
test("work makes cars and ships better step by step, and every step has a price", () => {
  assert.equal(MOTOR.length, STEPS); assert.equal(TYRES.length, STEPS); assert.equal(DRIVE.length, STEPS);
  for (const l of KEEPABLE) { let was = GARAGE[l]; for (let i = 1; i <= STEPS; i++) { const q = tuned(GARAGE[l], { motor: i, tyres: i }); assert.ok(q.top > was.top && q.pull > was.pull && q.grip > was.grip); was = q; } assert.ok(was.top < 90, l); } assert.equal(tuned(GARAGE.one, null), GARAGE.one);
  const ship = { speed: 1, turn: 1, hull: 1 }; assert.equal(worked(ship, undefined), ship); assert.ok(worked(ship, { drive: 3, hull: 3 }).speed < 1.3);
  assert.equal(baysOf([]), 6); assert.equal(baysOf(["bays"]), MAX_CARS); assert.equal(padsOf([]), 3); assert.equal(padsOf(["deck"]), 9); assert.ok(ROOMS.every((r) => r.price > 0)); assert.ok(PLOT.hx > 20);
});
