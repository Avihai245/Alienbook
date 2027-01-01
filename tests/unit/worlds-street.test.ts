import assert from "node:assert/strict";
import { test } from "node:test";
import { WORLD_KEYS, freshSave, readSave } from "@/features/worlds/data";
import { FED, blend, reach, search, sees } from "@/features/worlds/engine/eyes";
import { Street, mouth, toLine, walkTime, zebra } from "@/features/worlds/engine/street";
import type { Edge } from "@/features/worlds/engine/citymap";
import { MINDS_MAX, feeling, mindOf, opinion, readMinds, remember, soulOf, type Minds } from "@/features/worlds/minds";
import { joinSaves } from "@/features/worlds/online";
import { bark, call, duet, fact, favour, greet, wind, type Cue, type Scene } from "@/features/worlds/talk";

const dice = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const road = (i: number, a: number, b: number, kind = 3, w = 14): Edge => ({ i, a, b, kind, w, len: 100, link: false, oneway: false, high: false, name: "", p: new Float32Array(4), up: new Float32Array(2), s: new Float32Array([0, 100]), cut: [8, 8, 8, 8] });
/** One crossing, node 0, with four streets. With lights, 0 and 2 go together, and so do 1 and 3. */
function net(lit: boolean, kinds = [3, 3, 3, 3]) {
  const edges = [1, 2, 3, 4].map((n, i) => road(i, 0, n, kinds[i])), m = new Map<number, 0 | 1>([[0, 0], [1, 1], [2, 0], [3, 1]]);
  return { edges, at: [[0, 1, 2, 3], [0], [1], [2], [3]], lights: lit ? new Map([[0, m]]) : new Map(), hasFoot: () => true, light: (n: number, e: number, t: number): 0 | 1 | 2 => { if (!lit || n) return 0; const q = ((t % 30) + 30) % 30, g = m.get(e) ? (q + 15) % 30 : q; return g < 11.5 ? 0 : g < 13.5 ? 1 : 2; } };
}
test("a car stops at the line, in front of the zebra", () => {
  const e = road(0, 0, 1); assert.equal(mouth(e, 0), 8); assert.ok(zebra(e, 0) > 8 && zebra(e, 0) < 12); assert.ok(zebra(e, 1) > 88 && zebra(e, 1) < 92); const middle = mouth(e, 0) + 8 + toLine(e, 0, 30); assert.equal(middle, 30); assert.ok(8 + mouth(e, 0) - 2.4 > zebra(e, 0) + 1.5, "the front of the car stays off the stripes");
});
test("red stops cars and lets people walk, green does the opposite", () => {
  const s = new Street(net(true)), me = { id: {}, node: 0, e: 0, d: 10, v: 8, left: false }; s.t = 2; assert.equal(s.stop(me), false); assert.equal(s.mayWalk(net(true).edges[0], 0, 9), false); s.t = 14; assert.equal(s.stop(me), true); assert.equal(s.mayWalk(net(true).edges[0], 0, 0), true);
  s.t = 29; assert.equal(s.mayWalk(net(true).edges[0], 0, 9), false, "not enough red left to get over"); assert.ok(walkTime(road(0, 0, 1)) < 12);
});
test("nobody can walk while the cars of that street drive, at any second", () => { const n = net(true), s = new Street(n); for (let t = 0; t < 60; t += 0.25) for (const e of n.edges) { s.t = t; if (s.mayWalk(e, 0, 5)) for (let k = 0; k <= walkTime(e); k += 0.5) assert.equal(n.light(0, e.i, t + k), 2); } });
test("who turns left waits for who comes towards them", () => { const s = new Street(net(true)); s.t = 2; const a = { id: {}, node: 0, e: 0, d: 2, v: 6, left: true }, b = { id: {}, node: 0, e: 2, d: 8, v: 9, left: false }; s.coming.set(a.id, a); assert.equal(s.stop(a), false); s.coming.set(b.id, b); assert.equal(s.stop(a), true); assert.equal(s.stop(b), false); });
test("without lights the big street goes first, then whoever came first", () => {
  const big = new Street(net(false, [5, 2, 5, 2])), a = { id: {}, node: 0, e: 0, d: 4, v: 6, left: false }, b = { id: {}, node: 0, e: 1, d: 9, v: 9, left: false }; big.coming.set(a.id, a); big.coming.set(b.id, b); assert.equal(big.stop(a), true); assert.equal(big.stop(b), false);
  const even = new Street(net(false)), c = { ...a, id: {} }, d = { ...b, id: {}, d: 6 }; even.coming.set(c.id, c); even.coming.set(d.id, d); assert.equal(even.stop(c), false); assert.equal(even.stop(d), true); even.t = 5; assert.equal(even.stop(d), false, "nobody waits for ever");
});
test("people on a zebra stop the cars, and a fast car keeps people on the kerb", () => { const n = net(false), s = new Street(n), e = n.edges[0], c = { id: {}, node: 0, e: 0, d: 9, v: 7, left: false }; s.coming.set(c.id, c); assert.equal(s.mayWalk(e, 0, 1), false); s.coming.clear(); assert.equal(s.mayWalk(e, 0, 1), true); s.walk(e, 0, 1); assert.equal(s.stop(c), true); s.t = 2; assert.equal(s.stop({ ...c, d: 20 }), false); });

test("a patrol sees what is in front of it, less at night, and the Federation more", () => {
  assert.ok(sees("car", 60, 0, 0, 1)); assert.ok(!sees("car", 60, Math.PI, 0, 1), "not behind it"); assert.ok(sees("car", 9, Math.PI, 0, 1)); assert.ok(!sees("car", 60, 0, 1, 1), "not that far at night"); assert.ok(sees("car", 60, 0, 1, 1, true)); for (const k of ["officer", "car", "heli"] as const) assert.ok(reach(k, 1, true) > reach(k, 0, false)); assert.ok(FED > 2);
});
test("another car, or standing still, hides you", () => { const b = (known: boolean, speed: number) => blend({ mode: "car", speed, known }); assert.ok(b(false, 9) < b(true, 9)); assert.ok(b(false, 0) < 0.3); assert.ok(blend({ mode: "foot", speed: 8, known: true }) > blend({ mode: "foot", speed: 0, known: true })); });
test("they look for you further and further out from the last place", () => { let near = 0, far = 0; for (let t = 0; t < 300; t += 6) { const a = search({ x: 0, z: 0 }, 2, 1, t), b = search({ x: 0, z: 0 }, 20, 1, t); near = Math.max(near, Math.hypot(a.x, a.z)); far = Math.max(far, Math.hypot(b.x, b.z)); } assert.ok(near < 30 && far > 60 && far < 140); });

test("the same street has the same people", () => { const a = soulOf("newyork", 10, 20, "p3"), b = soulOf("newyork", 90, 120, "p3"); assert.deepEqual(a, b); assert.notEqual(soulOf("newyork", 400, 20, "p3").id, a.id); assert.equal(soulOf("earth", 1, 1, "grey").alien, true); const names = new Set(Array.from({ length: 200 }, (_, i) => soulOf("earth", i * 170, 0, "p1").name)); assert.ok(names.size > 120); });
test("they remember what you did, and forgive slowly", () => {
  const m: Minds = {}; remember(m, "earth:0:0:p1", "met", 10); assert.equal(mindOf(m, "earth:0:0:p1")!.met, 1); const hurt = remember(m, "earth:0:0:p1", "hit", 10); assert.ok(hurt.like < -30); assert.equal(remember(m, "earth:0:0:p1", "met", 11).did, "hit", "a hello does not wipe it out");
  assert.ok(opinion(m, {}, "earth", "earth:0:0:p1", 100, 12).like < 0); let q = hurt; for (let d = 12; d < 30; d++) q = remember(m, "earth:0:0:p1", "sorry", d); assert.equal(q.like, 5); const k = remember(m, "earth:0:1:p2", "kind", 3).like; assert.equal(remember(m, "earth:0:1:p2", "kind", 3).like, k, "once a day"); assert.equal(mindOf(m, "constructor"), null);
});
test("the street talks: people who never met you have heard", () => { const l = Array.from({ length: 60 }, (_, i) => opinion({}, { earth: [1, 10] }, "earth", `earth:${i}:0:p1`, 0, 11)); assert.ok(l.some((o) => o.why === "heard" && o.like < 0)); assert.ok(l.some((o) => o.why === "none")); assert.ok(l.every((o) => o.like > -50)); assert.equal(opinion({}, { earth: [1, 10] }, "earth", "earth:1:0:p1", 0, 20).why, "none"); });
test("memories fit in the save, and nothing odd gets in", () => {
  const m: Minds = {}; for (let i = 0; i < 300; i++) remember(m, `newyork:${i}:-12:interdimensional`, i === 5 ? "hit" : "met", 400); assert.equal(Object.keys(m).length, MINDS_MAX); assert.ok(m["newyork:5:-12:interdimensional"], "what matters stays"); const s = { ...freshSave(), minds: m, word: { newyork: [1, 400] as [number, number] } };
  assert.ok(JSON.stringify(s.minds).length < 6000); assert.deepEqual(readSave(JSON.stringify(s)).minds, m); assert.deepEqual(readSave(JSON.stringify(s)).word, s.word); assert.deepEqual(readMinds({ "x y": [1, 1, 1, 1], "earth:0:0:p1": [500, 1, 1, 1], __proto__: [0, 0, 0, 0], "earth:0:0:p2": [1, 1, 1, 1] }), { "earth:0:0:p2": [1, 1, 1, 1] });
  const a = { ...freshSave(), minds: { "earth:0:0:p1": [5, 1, 0, 9] } as Minds }, b = { ...freshSave(), minds: { "earth:0:0:p1": [-40, 1, 1, 12], "earth:0:0:p2": [1, 1, 0, 2] } as Minds }; assert.equal(joinSaves(a, b, true).minds["earth:0:0:p1"][0], -40); assert.equal(Object.keys(joinSaves(a, b, true).minds).length, 2);
});
test("every line is one somebody can read in the street", () => {
  const r = dice(7), all = new Set<string>(); for (const w of WORLD_KEYS) for (let i = 0; i < 120; i++) { const q = soulOf(w, i * 200, 0, i % 3 ? "p1" : "nordic"), s: Scene = { world: w, night: i % 2 > 0, wet: i % 5 === 0, alien: i % 4 > 0, r }; for (const c of ["idle", "kerb", "thanks", "near", "down", "chase", "ship", "bad", "friend", "report"] as Cue[]) all.add(bark(c, q, s, "hit")); all.add(greet(q, { like: -40, why: "self", did: "hit", met: 1, days: i % 9 }, s)); all.add(greet(q, { like: 0, why: "none", did: null, met: 0, days: 0 }, s)); const f = fact(w, () => false, r); all.add(f.text); assert.ok(f.text.includes("On record: ") || f.text.includes("People say: ")); all.add(favour(r).line); for (const t of [...duet(r), ...call(r)]) all.add(t); }
  assert.ok(all.size > 200, String(all.size)); for (const t of all) { assert.ok(t.length > 1 && t.length < 330, t); assert.doesNotMatch(t, /—|undefined|null|  /, t); } assert.equal(wind(0, -5), "north"); assert.equal(wind(5, 0), "east"); assert.equal(wind(-5, 5), "south-west"); assert.equal(feeling(-80), "Angry with you");
});
