import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { FACES, face, kind } from "@/features/landing/life";

test("every species on the landing page has a portrait and a name, and humans are among them", () => {
  for (const k of FACES) { assert.ok(existsSync(`public${face(k)}`), k); assert.ok(kind(k)); }
  assert.ok(FACES.includes("human"));
  assert.equal(new Set(FACES).size, FACES.length);
});
