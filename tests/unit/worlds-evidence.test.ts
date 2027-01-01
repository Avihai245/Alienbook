import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { timelineIds } from "@/features/atlas/entries";
import { DOSSIERS } from "@/features/atlas/dossiers";
import { topicBySlug } from "@/features/topics/topics";
import { WORLDS, freshSave, planetOf, readSave } from "@/features/worlds/data";
import { DROPS } from "@/features/worlds/economy";
import { EXHIBITS, exhibitsOf, seenKey } from "@/features/worlds/evidence";

test("every piece of evidence says both sides, names a source and opens a page that exists", () => {
  assert.equal(new Set(EXHIBITS.map((e) => e.key)).size, EXHIBITS.length);
  for (const e of EXHIBITS) {
    assert.ok(WORLDS[e.world], e.key); assert.ok(e.record.length > 60 && e.claim.length > 60, e.key); assert.match(e.source.url, /^https:\/\//);
    const [, , a, b] = e.read.href.split("/"), ok = a === "t" ? !!topicBySlug(b) : a === "timeline" ? timelineIds().includes(b) : a === "archive" ? existsSync("src/app/(app)/atlas/archive/page.tsx") : DOSSIERS.some((d) => d.key === a);
    assert.ok(e.read.href.startsWith("/atlas/") && ok, e.read.href);
  }
});
test("what you found is kept in the save, and the sites are on Earth", () => {
  const s = freshSave(); s.found = EXHIBITS.map(seenKey); assert.deepEqual(readSave(JSON.stringify(s)).found, s.found);
  for (const w of ["giza", "roswell", "antarctica"] as const) { assert.equal(planetOf(w), "earth"); assert.ok(exhibitsOf(w).length >= 5); assert.ok(DROPS[w].place); }
});
