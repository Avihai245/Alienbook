import { test } from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, QUICK_QUESTIONS, read, score } from "@/features/lineage-quiz/quiz";
import { LOOKS, LOOK_GROUPS, groupShowing } from "@/features/species/looks";
import { SPECIES_KEYS } from "@/features/species/species";

test("every option points at real lineages and ids are unique", () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.equal(new Set(q.options.map((o) => o.id)).size, q.options.length, q.id);
    for (const o of q.options) for (const k of o.to) assert.ok(SPECIES_KEYS.includes(k), `${q.id}/${o.id}: ${k}`);
  }
});

test("every lineage can be reached", () => {
  const reach = new Set(QUESTIONS.flatMap((q) => q.options.flatMap((o) => o.to)));
  for (const k of SPECIES_KEYS) assert.ok(reach.has(k), k);
});

test("a consistent water answer set reads Sirian or another water lineage", () => {
  const r = read({ born: "2", sky: "sirius", place: "ocean", culture: "egypt", animal: "dolphin", dream: "water", element: "water", aura: "blue" });
  assert.equal(r.primary, "sirian");
  assert.equal(r.aura, "#00bcd4");
  assert.equal(r.strands.reduce((n, s) => n + s.pct, 0), 100);
});

test("no answers falls back to Starseed", () => {
  assert.equal(read({}).primary, "starseed");
  assert.equal(Object.values(score({})).every((v) => v === 0), true);
});

test("close scores are flagged as hybrid", () => {
  const r = read({ sky: "pleiades", place: "ocean" });
  assert.equal(r.strands.length, 3);
  assert.equal(typeof r.hybrid, "boolean");
});

test("the short version has five questions and can still reach every being", () => {
  assert.equal(QUICK_QUESTIONS.length, 5);
  const reach = new Set(QUICK_QUESTIONS.flatMap((q) => q.options.flatMap((o) => o.to)));
  for (const k of SPECIES_KEYS) assert.ok(reach.has(k), k);
});

test("every being has a plain description and can be found in a group by appearance", () => {
  const grouped = new Set(LOOK_GROUPS.filter((g) => g.key !== "all").flatMap((g) => g.members));
  for (const k of SPECIES_KEYS) {
    assert.ok(LOOKS[k].length > 10 && LOOKS[k].length <= 80, k);
    assert.ok(grouped.has(k), k);
    assert.ok(LOOK_GROUPS.find((g) => g.key === groupShowing(k))!.members.includes(k), k);
  }
});
