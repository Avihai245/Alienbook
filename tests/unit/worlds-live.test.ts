import assert from "node:assert/strict";
import { test } from "node:test";
import { craftOf } from "@/features/worlds/cases";
import { readSave, freshSave } from "@/features/worlds/data";
import { LIVES, LIVE_MS, TASKS, freshToday, inWords, liveList, liveNow, pathOf, readToday, tally, tasksOf } from "@/features/worlds/live";

const H = 3_600_000, T = Date.parse("2027-01-01T19:00:00Z");
test("something happens every hour, at the same moment for everybody", () => {
  const a = liveNow(T); assert.ok(a.on); assert.equal(a.left, LIVE_MS); assert.ok(liveNow(T + LIVE_MS - 1).on); const b = liveNow(T + LIVE_MS); assert.equal(b.on, false); assert.equal(b.id, a.id + 1); assert.equal(b.left, H - LIVE_MS); assert.equal(b.starts, T + H);
  assert.equal(new Set(Array.from({ length: LIVES.length }, (_, i) => liveNow(T + i * H).live.key)).size, LIVES.length); const l = liveList(T + LIVE_MS, 3); assert.deepEqual(l.map((x) => x.starts), [T + H, T + 2 * H, T + 3 * H]); for (const x of LIVES) assert.ok(craftOf(x.ship), x.key);
});
test("what moves never jumps, and can be followed", () => {
  for (const [k, max] of [["lights", 8], ["chase", 190]] as const) for (let id = 0; id < 4; id++) for (let s = 0; s < 1500; s += 1) { const a = pathOf(k, id, s), b = pathOf(k, id, s + 0.1); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 10 < max, `${k} at ${s}`); assert.ok(a[1] > 50); }
});
test("three things to do every day, one of each kind, and all of them come by", () => {
  const seen = new Set<string>(); for (let d = 0; d < 120; d++) { const l = tasksOf(new Date(T + d * 24 * H).toISOString().slice(0, 10)); assert.deepEqual(l.map((t) => t.hard), [0, 1, 2]); l.forEach((t) => seen.add(t.key)); } assert.equal(seen.size, TASKS.length);
});
test("a task pays once, and the last of the three says so", () => {
  const t = freshToday("2027-01-01"), l = tasksOf(t.day); assert.equal(tally(t, TASKS.find((x) => !l.includes(x))!.key, 5), null);
  assert.equal(tally(t, l[0].key, l[0].n / 2), null); assert.deepEqual(tally(t, l[0].key, l[0].n), { task: l[0], all: false }); assert.equal(tally(t, l[0].key, l[0].n), null); assert.equal(tally(t, l[1].key, l[1].n)?.all, false); assert.equal(tally(t, l[2].key, l[2].n)?.all, true);
});
test("today survives a save, and nonsense does not", () => {
  const t = freshToday("2027-01-01"), k = tasksOf(t.day)[0]; tally(t, k.key, 2); const s = readSave(JSON.stringify({ ...freshSave(), today: t, live: 499_699 })); assert.deepEqual(s.today, t); assert.equal(s.live, 499_699);
  assert.deepEqual(readToday({ day: "soon", got: {} }), freshToday()); assert.deepEqual(readToday({ day: "2027-01-01", got: { [k.key]: 1e9, bank: 4, toString: 2 }, all: "yes" }), { day: "2027-01-01", got: { [k.key]: k.n }, all: false }); assert.deepEqual(readSave(JSON.stringify({ v: 4, dust: 5 })).today, freshToday());
});
test("time in words", () => { assert.equal(inWords(65_000), "1:05"); assert.equal(inWords(0), "0:00"); assert.equal(inWords(H + 120_000), "1 h 2 min"); });
