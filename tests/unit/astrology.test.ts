import { test } from "node:test";
import assert from "node:assert/strict";
import { chart, longitude, mercury, places, readSky, rising, signAt, skySlug, three, worlds, zoned, moonLeaves, type City } from "@/features/astrology/chart";
import { SIGNS, REAL } from "@/features/astrology/signs";
import { houseOf, match, today } from "@/features/astrology/readings";
import { chinese, chineseNewYear, lifeNumber, maya } from "@/features/astrology/calendars";
import data from "@/features/astrology/cities.json" with { type: "json" };

const near = (a: number, b: number, e: number, m?: string) => assert.ok(Math.abs(((a - b + 540) % 360) - 180) <= e, `${m ?? ""} ${a} vs ${b}`);
const sign = (k: string) => SIGNS.find((s) => s.key === k)!;

test("the Sun enters the signs at the equinoxes and solstices", () => {
  // Published: March equinox 2024-03-20 03:06 UTC, June solstice 2024-06-20 20:51, December solstice 2025-12-21 15:03.
  near(longitude("Sun", new Date("2024-03-20T03:06Z")), 0, 0.01);
  near(longitude("Sun", new Date("2024-06-20T20:51Z")), 90, 0.01);
  near(longitude("Sun", new Date("2025-12-21T15:03Z")), 270, 0.01);
});
test("planets match a published ephemeris at J2000", () => {
  // Apparent geocentric longitudes, 2000-01-01 12:00 TT (reference values for the J2000 epoch, to a few arcminutes).
  const p = Object.fromEntries(places(new Date("2000-01-01T11:59Z")).map((x) => [x.key, x.lon]));
  for (const [k, v] of Object.entries({ Sun: 280.37, Moon: 223.32, Mercury: 271.89, Venus: 241.57, Mars: 327.96, Jupiter: 25.25, Saturn: 40.4, Uranus: 314.81, Neptune: 303.19, Pluto: 251.45 })) near(p[k], v, 0.06, k);
});
test("the rising sign: at sunrise it is the Sun's own sign, twelve hours later the opposite", () => {
  const up = new Date("2024-03-20T06:08Z");  // Sun on the horizon at the equator, Greenwich, on the equinox
  near(rising(up, 0, 0), longitude("Sun", up), 1.5);
  near(rising(new Date(up.getTime() + 12 * 3600_000), 0, 0), longitude("Sun", up) + 180, 2.5);
});
test("wall clocks follow the rules of their own year", () => {
  assert.equal(zoned("1990-07-15", "14:30", "America/New_York").toISOString(), "1990-07-15T18:30:00.000Z");
  assert.equal(zoned("1990-01-15", "14:30", "America/New_York").toISOString(), "1990-01-15T19:30:00.000Z");
  assert.equal(zoned("1985-08-01", "08:00", "Asia/Jerusalem").toISOString(), "1985-08-01T05:00:00.000Z");
});
test("a chart without a time says what it does not know", () => {
  const jeru: City = { name: "Jerusalem", country: "Israel", lat: 31.78, lon: 35.22, zone: "Asia/Jerusalem" };
  const c = chart({ date: "1990-08-01" }, "Asia/Jerusalem");
  assert.equal(c.sun.key, "leo"); assert.equal(c.real.key, "cancer"); assert.equal(c.rising, null); assert.ok(c.moons.length >= 1);
  const full = chart({ date: "1990-08-01", time: "06:00", city: jeru });
  assert.equal(full.rising!.sign.key, "leo", "born at sunrise: rising sign equals Sun sign"); assert.ok(full.moon);
});
test("the real Sun: Ophiuchus is there, every day has a constellation, and the calendar we print is right", () => {
  const seen = new Set<string>(); let agree = 0;
  const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  for (let i = 0; i < 365; i++) {
    const at = new Date(Date.UTC(2026, 0, 1 + i, 12)), c = chart({ date: at.toISOString().slice(0, 10) });
    assert.ok(c.real.key, c.real.con); seen.add(c.real.key); if (c.real.key === c.sun.key) agree++;
    assert.ok(readSky(skySlug(three(c))), skySlug(three(c)));
    const m = /^(\d+) ?(\w+)? to (\d+) (\w+)$/.exec(c.real.days)!, day = (d: string, mo: string) => Date.UTC(2026, M.indexOf(mo), +d, 12), a = day(m[1], m[2] ?? m[4]), b = day(m[3], m[4]), t = at.getTime(), slack = 86_400_000;
    assert.ok(a <= b ? t >= a - slack && t <= b + slack : t >= a - slack || t <= b + slack, `${at.toISOString().slice(0, 10)} ${c.real.name} ${c.real.days}`);
  }
  assert.equal(seen.size, 13); assert.equal(Object.keys(REAL).length, 13);
  assert.ok(agree > 30 && agree < 75, `sign and sky agree on ${agree} days`);
});
test("shared skies carry signs only, and impossible ones are refused", () => {
  const t = readSky("leo-virgo-x-cancer")!;
  assert.equal(t.sun.name, "Leo"); assert.equal(t.rising, null); assert.equal(skySlug(t), "leo-virgo-x-cancer");
  for (const bad of ["", "leo", "leo-virgo-x-pisces", "leo-virgo-zzz-cancer", "x-virgo-x-cancer", "leo-virgo-x-cancer-1990"]) assert.equal(readSky(bad), null, bad);
});
test("seen from another planet: at Mars opposition the Sun is opposite where we see Mars", () => {
  const at = new Date("2025-01-16T02:30Z");  // Mars opposition: Earth, seen from the Sun, in line with Mars, so both share one Sun sign
  assert.equal(worlds(at).find((w) => w.key === "Mars")!.sign.key, signAt(longitude("Sun", at)).key);
});
test("Mercury retrograde windows", () => {
  const a = mercury(new Date("2024-07-01T00:00Z"));   // published: 5 to 28 August 2024
  assert.equal(a.retro, false); assert.ok(Math.abs(a.from!.getTime() - Date.parse("2024-08-05T04:56Z")) < 6 * 3600_000); assert.ok(Math.abs(a.to.getTime() - Date.parse("2024-08-28T21:14Z")) < 6 * 3600_000);
  assert.equal(mercury(new Date("2024-08-15T00:00Z")).retro, true);
  const now = new Date("2026-05-01T00:00Z"), out = moonLeaves(now); assert.ok(out > now && out.getTime() - now.getTime() < 2.8 * 86_400_000);
});
test("matches are the same both ways and stay in range", () => {
  for (const a of SIGNS) for (const b of SIGNS) {
    const x = readSky(`${a.key}-${b.key}-x-${a.key}`)!, y = readSky(`${b.key}-${a.key}-x-${b.key}`)!, m = match(x, y);
    assert.equal(m.score, match(y, x).score); assert.ok(m.score >= 50 && m.score <= 99); assert.ok(m.lines.every((l) => l.say && l.title));
  }
  assert.equal(houseOf(sign("leo"), sign("leo")), 1); assert.equal(houseOf(sign("leo"), sign("cancer")), 12); assert.equal(today(sign("aries"), sign("libra")).house, 7);
});
test("other calendars", () => {
  const ny: Record<number, string> = { 1966: "1966-01-21", 1985: "1985-02-20", 1990: "1990-01-27", 2000: "2000-02-05", 2015: "2015-02-19", 2020: "2020-01-25", 2023: "2023-01-22", 2024: "2024-02-10", 2025: "2025-01-29", 2026: "2026-02-17", 2027: "2027-02-06" };
  for (const [y, d] of Object.entries(ny)) assert.equal(new Date((chineseNewYear(+y) - 2440588) * 86_400_000).toISOString().slice(0, 10), d);
  assert.deepEqual([chinese("1990-01-26").animal, chinese("1990-01-27").animal, chinese("1990-08-01").element], ["Snake", "Horse", "Metal"]);
  assert.deepEqual([maya("2012-12-21").number, maya("2012-12-21").name], [4, "Ajaw"]);
  assert.equal(lifeNumber("1990-08-01").number, 1);
});
test("every city has a zone and a country", () => {
  assert.ok(data.cities.length > 2500);
  for (const c of data.cities) { assert.ok(data.zones[c[4] as number] && data.countries[c[1] as number], String(c[0])); }
});
