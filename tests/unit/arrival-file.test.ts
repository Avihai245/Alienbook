import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivalFile, moonPath, readArrival } from "@/features/arrival/arrival";
import { project, spiral } from "@/features/atlas/galaxy";
import { CONSTELLATIONS } from "@/features/learn/constellations";
import { PATHS } from "@/features/learn/paths";

const today = new Date("2026-12-30T12:00:00Z");

test("only real dates from 1900 to today are arrivals", () => {
  assert.equal(readArrival("1990-05-14", today)?.toISOString(), "1990-05-14T12:00:00.000Z");
  assert.ok(readArrival("2026-12-30", new Date("2026-12-30T01:00:00Z")), "today counts from midnight");
  for (const bad of ["", null, "1990-02-30", "1899-12-31", "2026-12-31", "2027-01-01", "14-05-1990", "1990-5-14", "1990-05-14x"]) assert.equal(readArrival(bad, today), null, String(bad));
});

test("the Moon matches known nights", () => {
  const landing = arrivalFile(readArrival("1969-07-20", today)!, today);   // Apollo 11: a waxing crescent, about a third lit
  assert.equal(landing.moon.name, "Waxing Crescent Moon"); assert.ok(landing.lit > 25 && landing.lit < 45, `${landing.lit}`);
  const eclipse = arrivalFile(readArrival("1999-08-11", today)!, today);   // a total solar eclipse is always a new moon
  assert.equal(eclipse.moon.name, "New Moon"); assert.equal(eclipse.lit, 0);
});

test("the star and the Record entry fit the date", () => {
  const a = arrivalFile(readArrival("1990-03-01", today)!, today);
  assert.equal(a.star.name, "Arcturus"); assert.match(a.star.line, /around the time you were born/);
  const roswell = arrivalFile(readArrival("1947-07-08", today)!, today);
  assert.match(roswell.event.title, /Roswell/); assert.equal(roswell.eventLine, "The same day");
  assert.ok(a.since > 0 && roswell.since > a.since);
  for (let y = 1900; y <= 2026; y++) { const f = arrivalFile(readArrival(`${y}-01-01`, today)!, today); assert.ok(f.star.ly > 0 && f.event && !/NaN|undefined/.test(f.eventLine + f.star.line)); }
});

test("the lit side is on the right while the Moon grows and on the left while it shrinks", () => {
  assert.match(moonPath({ illumination: 0.25, waxing: true }, 50), /^M0 -50 A50 50 0 0 1 0 50 A25\.00 50 0 0 0 0 -50 Z$/);
  assert.match(moonPath({ illumination: 0.75, waxing: false }, 50), /^M0 -50 A50 50 0 0 0 0 50 A25\.00 50 0 0 0 0 -50 Z$/);
});

test("every lesson on a path has its own star", () => {
  for (const p of PATHS) {
    const c = CONSTELLATIONS[p.id];
    assert.equal(c?.stars.length, p.steps.length, p.id);
    assert.ok(c.lines.flat().every((i) => i >= 0 && i < c.stars.length), p.id);
  }
});

test("the galaxy stays inside its box at any turn", () => {
  for (const [w, h] of [[360, 340], [1440, 600]]) for (let k = 0; k < 40; k++) for (const u of [0, 0.5, 1]) {
    const q = project(spiral(u, k / 6), w, h);
    assert.ok(q.x > 0 && q.x < w && q.y > 0 && q.y < h, `${q.x},${q.y} in ${w}x${h}`);
  }
});
