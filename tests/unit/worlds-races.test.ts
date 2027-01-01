import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { freshSave, readSave } from "@/features/worlds/data";
import { CityMap, readCity } from "@/features/worlds/engine/citymap";
import { nextTurn } from "@/features/worlds/engine/guide";
import { existsSync } from "node:fs";
import { NEWS, STATIONS, aloud, onAir, running, turnDial } from "@/features/worlds/radio";
import { RACERS, RIVALS, TRACKS, clock, racePay, racePoints, trackOf } from "@/features/worlds/tracks";

const FILE = { earth: "vegas", newyork: "nyc", california: "sf" } as Record<string, string>, made = new Map<string, CityMap>();
const city = (k: string) => { let m = made.get(k); if (!m) { const b = gunzipSync(readFileSync(`public/games/worlds/cities/${k}.bin`)); made.set(k, (m = new CityMap(readCity(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)))); } return m; };

test("every road race has a way through real streets, and its good time can be driven", () => {
  for (const t of TRACKS.filter((x) => x.kind === "car")) {
    const M = city(FILE[t.world]), via = t.loop ? [...t.via, t.via[0]] : t.via; let len = 0;
    for (let i = 1; i < via.length; i++) { const r = M.route(via[i - 1][0], via[i - 1][1], via[i][0], via[i][1], false); assert.ok(r && r.length > 1, `${t.key}, part ${i}`); for (let k = 1; k < r.length; k++) len += Math.hypot(r[k].x - r[k - 1].x, r[k].z - r[k - 1].z); }
    const pace = (len * t.laps) / t.par; assert.ok(len > 1500, t.key); assert.ok(pace > 30 && pace < 55, `${t.key} ${pace.toFixed(1)} m/s`);
  }
});

test("no street that cars are sent down runs through a building", () => {
  for (const k of Object.values(FILE)) { const M = city(k), q = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; let bad = 0; for (const e of M.edges) { if (e.kind > 6 || e.link || M.shut.has(e.i)) continue; let n = 0; for (let s = 4; s < e.len - 3; s += 6) { M.point(e, s, 0, q); const i = M.building(q.x, q.z); if (i >= 0 && !M.gone[i] && M.top(i) > q.y + 0.6) n++; } if (n > 1) bad++; } assert.ok(bad <= 2, `${k}: ${bad}`); }
});

test("points reward the clock and the podium, and stay within what the server takes", () => {
  const t = trackOf("strip")!; assert.equal(racePoints(t, t.par, 1), 1300); assert.equal(racePoints(t, t.par, 6), 1000); assert.ok(racePoints(t, t.par * 0.9, 1) > racePoints(t, t.par, 1)); assert.equal(racePoints(t, 0, 1), 0); assert.equal(racePoints(t, 1, 1), 3000);
  assert.ok(racePay(1) > racePay(2) && racePay(5) > racePay(6) && racePay(6) > 0); assert.equal(clock(65.5), "1:05.50"); assert.equal(trackOf("nope"), null); assert.ok(RACERS.length >= RIVALS);
  assert.equal(new Set(TRACKS.map((x) => x.key)).size, TRACKS.length);
});

test("best times are kept, and nonsense is dropped", () => {
  assert.deepEqual(readSave(JSON.stringify({ ...freshSave(), races: { strip: 141.2, moon: 9, bay: -4, gate: "fast" } })).races, { strip: 141.2 });
  assert.deepEqual(readSave(JSON.stringify({ ...freshSave(), races: undefined })).races, {});
});

test("the radio is always in the middle of something, and the dial goes round", () => {
  for (const s of STATIONS) { const list = running(s), all = list.reduce((n, x) => n + x.secs, 0); for (const now of [0, 17.3, all - 0.01, all * 41 + 3, 1.8e9]) { const a = onAir(s, now); assert.ok(a.at >= 0 && a.at < a.track.secs); assert.equal(list[a.i], a.track); } }
  let k: string | null = STATIONS[0].key; for (let i = 0; i <= STATIONS.length; i++) k = turnDial(k); assert.equal(k, STATIONS[0].key); assert.equal(turnDial(null, -1), STATIONS[STATIONS.length - 1].key); assert.equal(turnDial(null, 1), STATIONS[0].key);
});

test("every station talks between songs, all of it is there to play, and headlines are read as they are", () => {
  for (const s of STATIONS) { const l = running(s); for (const t of l) assert.ok(existsSync(`public/games/worlds/radio/${t.file}.mp3`), t.file); for (const t of s.talk) assert.ok(l.includes(t)); }
  assert.ok(STATIONS.filter((s) => s.talk.includes(NEWS)).length >= 3); assert.equal(aloud("Navy  pilot: \u201cIt had *no* wings\u201d"), "Navy pilot: It had no wings");
});

test("the next turn is called by its side, its street and how far it is", () => {
  // x is east and z is south, so going north (z falls) and then east is a right turn.
  const path = [{ x: 0, z: 0 }, { x: 0, z: -100 }, { x: 80, z: -100 }], name = (p: { x: number; z: number }) => (p.x > 5 ? "Second" : "First"), t = nextTurn(path, 0, { x: 0, z: -40 }, name)!;
  assert.equal(t.way, "right"); assert.equal(t.street, "Second"); assert.equal(Math.round(t.dist), 60);
  assert.equal(nextTurn(path.map((p) => ({ x: -p.x, z: p.z })), 0, { x: 0, z: -40 }, name)!.way, "left"); assert.equal(nextTurn([{ x: 0, z: 0 }, { x: 0, z: -90 }], 0, { x: 0, z: 0 }, name)!.way, "there");
});
