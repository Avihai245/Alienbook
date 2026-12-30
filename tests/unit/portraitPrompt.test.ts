import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { headSquare } from "@/features/avatar/headSquare";
import { WORLDS as SCREEN } from "@/features/avatar/worlds";
import { SPECIES_KEYS } from "@/features/species/species";
import { FACES, NEW_FACE, WORLDS } from "../../supabase/functions/species-portrait/worlds";

const fn = readFileSync("supabase/functions/species-portrait/index.ts", "utf8");

test("every being has a look, a wardrobe, a lit world and a stage", () => {
  const looks = fn.slice(fn.indexOf("const LOOKS"), fn.indexOf("function cors"));
  for (const k of SPECIES_KEYS) {
    assert.ok(looks.includes(`  ${k}: "`), k);
    assert.ok(WORLDS[k]?.every((x) => x.length > 20), k);
    assert.ok(SCREEN[k].place, k);
  }
  assert.deepEqual(Object.keys(WORLDS).sort(), [...SPECIES_KEYS].sort());
});

test("the transformation never asks for a recognisable person", () => {
  const prompt = fn.slice(fn.indexOf("function promptFor"), fn.indexOf("// Scenes: the being"));
  assert.match(prompt, /must not recognise them/);
  assert.doesNotMatch(Object.values(FACES).join(" "), /same human face|own face/);
  // Lineages with a near-human face take only the build and the age from the photo.
  assert.match(prompt, /NEW_FACE\.has\(species\)\s*\? "Use the photo only for the build/);
  for (const k of NEW_FACE) assert.ok(FACES[k], k);
});

test("the head is cut from a full character, square pictures stay whole", () => {
  assert.deepEqual(headSquare(1024, 1536), { x: 256, y: 0, size: 512 });
  assert.deepEqual(headSquare(1024, 1024), { x: 0, y: 0, size: 1024 });
});
