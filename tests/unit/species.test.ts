import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPECIES, SPECIES_FAMILIES, SPECIES_KEYS, familyOf, isSpeciesKey, speciesKeyFromName } from "@/features/species/species";

const ORIGINAL_ENUM = ["pleiadian", "arcturian", "sirian", "lyran", "andromedan", "reptilian", "orion", "mantis", "human"];

test("every lineage belongs to exactly one family", () => {
  for (const k of SPECIES_KEYS) {
    const n = SPECIES_FAMILIES.filter((f) => f.members.includes(k)).length;
    assert.equal(n, 1, `${k} is in ${n} families`);
  }
  for (const f of SPECIES_FAMILIES) for (const m of f.members) assert.ok(isSpeciesKey(m), `${m} in ${f.key} is not a species`);
});

test("database enum (original + migration) matches the app's species list", () => {
  const sql = readFileSync("supabase/migrations/20261206000100_species_unification.sql", "utf8");
  const added = [...sql.matchAll(/add value if not exists '([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...ORIGINAL_ENUM, ...added].sort(), [...SPECIES_KEYS].sort());
});

test("the portrait function has a look for every lineage", () => {
  const fn = readFileSync("supabase/functions/species-portrait/index.ts", "utf8");
  for (const k of SPECIES_KEYS) assert.match(fn, new RegExp(`\\n  ${k}: "`), `missing portrait look for ${k}`);
});

test("species helpers", () => {
  assert.equal(speciesKeyFromName(null), "starseed");
  assert.equal(speciesKeyFromName("Zeta Grey"), "grey");
  assert.equal(speciesKeyFromName("anunnaki"), "anunnaki");
  assert.equal(familyOf("draconian"), "reptilian");
  assert.ok(SPECIES.hathor.eyeStyles.length >= 4);
});
