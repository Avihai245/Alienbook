import { test } from "node:test";
import assert from "node:assert/strict";
import { KINDS, bestMonth, findStar, lightLine, readStar, starShare } from "@/features/star/star";
import { NEAR } from "@/features/star/stars";

const now = new Date(Date.UTC(2026, 11, 30, 12)), at = (d: string) => readStar(`born-${d}`, now)!.at;

test("a shared star needs a known occasion and a real date up to today", () => {
  assert.equal(readStar("met-2001-05-14", now)?.kind.key, "met");
  for (const bad of ["born-2001-02-30", "born-2030-01-01", "x-2001-05-14", "2001-05-14", "born-1850-01-01", "", null]) assert.equal(readStar(bad, now), null, String(bad));
});
test("a star is only called yours when its light really left around that day", () => {
  for (let y = 1900; y <= 2026; y++) {
    const f = findStar(KINDS[0], at(`${y}-06-15`), now), off = Math.abs(f.star.ly - f.age);
    if (f.way === "in") assert.ok(off <= Math.max(0.6, f.age * 0.012), `${y}: ${f.star.name} is ${off} years off`);
    else assert.ok(f.star.ly > f.age && f.arrives >= 2026, `${y}: ${f.star.name}`);
    assert.ok(!/undefined|NaN/.test(lightLine(f) + starShare(f)));
  }
});
test("a recent day has no star yet, so its light is followed outward", () => {
  const f = findStar(KINDS[2], at("2025-12-30"), now);
  assert.equal(f.way, "out"); assert.equal(f.star.name, "Alpha Centauri"); assert.equal(f.arrives, 2030); assert.equal(f.passed, null);
});
test("almost every adult gets a star whose light fits", () => {
  let out = 0; for (let y = 1930; y <= 2008; y++) if (findStar(KINDS[0], at(`${y}-06-15`), now).way === "out") out++;
  assert.ok(out <= 4, `${out} years without a star`);
});
test("known stars stand highest in the evening when star charts say so", () => {
  const ra = (n: string) => NEAR.find((s) => s[0] === n)![2];
  assert.equal(bestMonth(ra("Vega")), "August"); assert.equal(bestMonth(ra("Sirius")), "February"); assert.equal(bestMonth(ra("Arcturus")), "June");
});
test("distances are sorted and names are clean", () => {
  NEAR.forEach((s, i) => { assert.ok(!i || s[1] >= NEAR[i - 1][1]); assert.ok(!/undefined| G\. /.test(s[0]), s[0]); });
});
