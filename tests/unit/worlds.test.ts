import { test } from "node:test";
import assert from "node:assert/strict";
import { GALAXIES, MAX_DUST, CITIES, MISSIONS, WORLDS, WORLD_KEYS, dailyGift, freshSave, nextGalaxy, planetOf, readSave, type WorldKey } from "@/features/worlds/data";
import { DROPS, RENT_MAX, SHIPS, clampKarma, jobPay, karmaName, karmaOk, makeJobs, priceFor, rent, streakPay, type Site } from "@/features/worlds/economy";

test("a broken or foreign save starts a new game", () => {
  for (const raw of [null, "", "{", "7", "[]", '"x"', "null"]) assert.deepEqual(readSave(raw), freshSave(), String(raw));
});

test("an old save keeps its progress, and what was earned becomes credits", () => {
  const s = readSave(JSON.stringify({ being: "reptilian", dust: 900, mission: 4, signals: { earth: [1, 1, 3, 99] }, seen: ["earth", "nowhere"], world: "earth", beamed: 2 }));
  assert.equal(s.being, "reptilian"); assert.equal(s.dust, 900); assert.equal(s.credits, 900); assert.equal(MISSIONS[s.mission].key, "call");
  assert.deepEqual(s.signals.earth, [1, 3]); assert.deepEqual(s.seen, ["earth"]);
});

test("the first version of the story maps onto the longer one", () => {
  const was = ["town", "wheels", "pier", "noticed", "call", "field", "hangar", "leave", "step", "light", "hole", "home", "islands", "throne"];
  was.forEach((k, i) => assert.equal(MISSIONS[readSave(JSON.stringify({ mission: i })).mission].key, k));
  assert.equal(MISSIONS[readSave(JSON.stringify({ mission: 14 })).mission].key, "own"); // finished then, so only the new end is left
  assert.equal(readSave(JSON.stringify({ v: 2, mission: 5 })).mission, 5); assert.equal(new Set(MISSIONS.map((m) => m.key)).size, MISSIONS.length);
});

test("coming back every day pays more, up to a week, and once a day", () => {
  const at = (d: string) => new Date(d + "T10:00:00Z"); let s = { day: "", days: 0 }; const paid: number[] = [];
  for (let i = 1; i <= 9; i++) { const g = dailyGift(s, at(`2027-01-0${i}`))!; paid.push(g.pay); s = g; assert.equal(dailyGift(s, at(`2027-01-0${i}`)), null); }
  assert.deepEqual(paid, [200, 400, 600, 800, 1000, 1200, 1400, 1400, 1400]); assert.equal(dailyGift(s, at("2027-01-20"))!.pay, 200); assert.equal(dailyGift(s, at("2027-01-02")), null);
});

test("values out of range are cut, unknown ships and far homes are dropped", () => {
  const s = readSave(JSON.stringify({ v: 2, dust: 9e12, credits: -5, karma: 900, mission: 99, ships: ["orb", "tank"], ship: "crown", perks: ["mind", "god"], homes: { mars: { x: 5, z: 5, level: 9 }, moon: { x: 1e9, z: 0, level: 1 } }, safe: 1e9 }));
  assert.equal(s.dust, MAX_DUST); assert.equal(s.credits, 0); assert.equal(s.karma, 100); assert.equal(s.mission, MISSIONS.length);
  assert.deepEqual(s.ships, ["orb"]); assert.equal(s.ship, null); assert.deepEqual(s.perks, ["mind"]); assert.equal(s.homes.mars?.level, 3); assert.equal(s.homes.moon, undefined); assert.equal(s.safe, RENT_MAX);
});

test("a save survives being written and read", () => {
  const s = { ...freshSave("nordic"), dust: 5000, credits: 120, karma: -40, ships: ["needle" as const], ship: "needle" as const, homes: { earth: { x: 1, z: 2, level: 2 } } };
  assert.deepEqual(readSave(JSON.stringify(s)), s);
});

test("karma opens some ships and lowers prices", () => {
  assert.equal(clampKarma(140), 100); assert.equal(clampKarma(-140), -100);
  assert.equal(karmaName(0), "Unknown"); assert.equal(karmaName(80), "Luminous"); assert.equal(karmaName(-80), "Feared");
  assert.ok(karmaOk(undefined, 0)); assert.ok(karmaOk(30, 30)); assert.ok(!karmaOk(30, 29)); assert.ok(karmaOk(-30, -30)); assert.ok(!karmaOk(-30, 0));
  assert.ok(priceFor(10000, 80) < priceFor(10000, 40)); assert.ok(priceFor(10000, 40) < priceFor(10000, 0));
  assert.equal(new Set(SHIPS.map((s) => s.key)).size, SHIPS.length); assert.ok(rent(3) > rent(2) && rent(2) > rent(1) && rent(0) === 0);
});

test("every black hole leads on, and the last leads home; every mission can be reached", () => {
  let g = GALAXIES[0]; for (let i = 0; i < GALAXIES.length; i++) g = nextGalaxy(g.key); assert.equal(g.key, GALAXIES[0].key);
  const lands = GALAXIES.flatMap((x) => x.bodies.map((b) => b.land)).filter(Boolean); assert.deepEqual([...lands].sort(), [...new Set(WORLD_KEYS.map(planetOf))].sort()); assert.ok(CITIES.every((c) => WORLD_KEYS.includes(c.key)));
  for (const m of MISSIONS) { assert.ok(m.pay > 0); if (m.ask.do === "reach" || m.ask.do === "land") assert.ok(WORLDS[m.ask.world], m.key); }
});

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const site = (world: WorldKey, r: () => number): Site => ({ world, from: { x: 0, y: 0, z: 0 }, city: world === "earth", spot: (n, a, b) => ({ x: n.x + a + r() * (b - a), y: 0, z: n.z }), ground: () => 40, street: () => ({ x: Math.round(r() * 8 - 4) * 100, y: 0, z: r() * 800 - 400 }), places: { pier: { x: -400, y: 0, z: 0 }, gate: { x: 600, y: 0, z: 0 }, ...Object.fromEntries(["chapel", "lucky", "port", "sphere", "pyramid", "needle", "paris", "wheel", "fountains", "sign"].map((k, i) => [k, { x: i * 40 - 200, y: 0, z: 90 }])) }, tour: ["wheel", "sphere", "pyramid", "needle", "paris"].map((key) => ({ key, label: key, top: 90 })), cards: ["sign", "paris", "fountains"].map((key) => ({ key, label: key })) });

test("every world has jobs, each with places to go, pay and enough time", () => {
  for (const w of WORLD_KEYS) for (let n = 1; n < 30; n++) {
    const jobs = makeJobs(site(w, dice(n * 77)), dice(n * 991));
    assert.ok(jobs.length >= 3, w); assert.equal(new Set(jobs.map((j) => j.kind)).size, jobs.length);
    for (const j of jobs) { assert.ok(j.pay > 0 && j.steps.length > 0, j.name); if (j.within !== undefined) assert.ok(j.within >= 20, `${j.name} ${j.within}`); if (j.kind === "courier") assert.notEqual(j.steps[0].world, w); if (j.kind === "rings") for (const s of j.steps) assert.ok(s.y >= 40 + 28); }
  }
  assert.equal(makeJobs(site("earth", dice(9)), dice(4)).length, 10);
  assert.deepEqual(Object.keys(DROPS).sort(), [...WORLD_KEYS].sort());
});

test("time left is a tip, never more than half", () => {
  const j = makeJobs(site("earth", dice(3)), dice(5)).find((x) => x.kind === "streets")!;
  assert.equal(jobPay(j, 0, 1), j.pay); assert.ok(jobPay(j, j.within!, 1) <= j.pay * 1.5 + 10); assert.ok(jobPay(j, 0, 1.5) > j.pay);
  assert.equal(streakPay(0), 1); assert.equal(streakPay(99), 2); assert.ok(jobPay(j, 0, 1, 3) > jobPay(j, 0, 1, 2)); assert.equal(jobPay(j, 0, 1, 50), j.pay * 2);
});
