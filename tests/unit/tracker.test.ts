import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACKER, countries, span } from "@/features/atlas/tracker";

test("every tracker row is complete and sourced", () => {
  assert.ok(TRACKER.length >= 60);
  for (const r of TRACKER) {
    assert.ok(r.name && r.country && r.summary.length > 40, r.name);
    assert.match(r.url, /^https:\/\//, r.name);
    assert.ok(["active", "closed", "unknown"].includes(r.status), r.name);
    for (const d of [r.start, r.end]) if (d) assert.match(d, /^\d{4}(-\d{2})?$/, `${r.name}: ${d}`);
    if (r.start && r.end) assert.ok(r.end >= r.start, `${r.name} ends before it starts`);
  }
  assert.equal(new Set(TRACKER.map((r) => `${r.country}|${r.name}`)).size, TRACKER.length, "no duplicates");
});

test("countries and spans", () => {
  const c = countries();
  assert.equal(c[0].name, "United States");
  assert.equal(c[c.length - 1].name, "United Nations");
  assert.equal(span({ start: "1952-03", end: "1970-01", status: "closed" }), "1952–1970");
  assert.equal(span({ start: "2022-07", end: null, status: "active" }), "2022–now");
  assert.equal(span({ start: "1966-04", end: "1966-04", status: "closed" }), "1966");
});
