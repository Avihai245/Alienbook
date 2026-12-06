import { test } from "node:test";
import assert from "node:assert/strict";
import { DOSSIERS } from "../../src/features/atlas/dossiers.ts";
import { TIMELINE } from "../../src/features/atlas/timeline.ts";
import { ARCHIVE } from "../../src/features/atlas/archive.ts";
import { eventDate } from "../../src/features/atlas/format.ts";
import { SPECIES_KEYS } from "../../src/features/species/species.ts";

test("every lineage has exactly one dossier", () => {
  assert.deepEqual([...DOSSIERS.map((d) => d.key)].sort(), [...SPECIES_KEYS].sort());
});

test("every dossier is complete and sourced", () => {
  for (const d of DOSSIERS) {
    assert.ok(d.story.length >= 2, d.key);
    assert.ok(d.sources.length >= 1, d.key);
    assert.ok(d.activation.length >= 1, d.key);
    assert.ok(d.skeptic.length > 10, d.key);
    for (const s of d.sources) if (s.url) assert.match(s.url, /^https:\/\//, d.key);
  }
});

test("timeline is chronological with valid dates", () => {
  for (let i = 1; i < TIMELINE.length; i++) assert.ok(TIMELINE[i - 1].date <= TIMELINE[i].date, TIMELINE[i].title);
  for (const e of TIMELINE) { assert.match(e.date, /^\d{4}(-\d{2}(-\d{2})?)?$/); assert.equal(Number(e.date.slice(0, 4)), e.year); }
});

test("archive ids are unique", () => { assert.equal(new Set(ARCHIVE.map((a) => a.id)).size, ARCHIVE.length); });

test("eventDate formats partial dates", () => {
  assert.equal(eventDate("1947-06-24"), "24 Jun 1947");
  assert.equal(eventDate("2026-07"), "Jul 2026");
  assert.equal(eventDate("2008"), "2008");
});
