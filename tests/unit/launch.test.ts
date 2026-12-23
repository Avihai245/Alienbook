import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOn, MIN_AGE } from "@/features/auth/age";
import { uuid } from "@/lib/uuid";
import { isChunkError } from "@/lib/chunkReload";

test("ageOn counts whole years and rejects bad dates", () => {
  const today = new Date(Date.UTC(2026, 11, 17));
  assert.equal(ageOn("2010-12-17", today), 16);
  assert.equal(ageOn("2010-12-18", today), 15);
  assert.equal(ageOn("2000-02-29", today), 26);
  assert.equal(ageOn("2026-12-18", today), null);
  assert.equal(ageOn("2001-02-30", today), null);
  assert.equal(ageOn("", today), null);
  assert.equal(MIN_AGE, 16);
});

test("uuid returns RFC 4122 v4 ids, also without crypto.randomUUID", () => {
  const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(uuid(), v4);
  const orig = globalThis.crypto.randomUUID;
  try {
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: undefined, configurable: true });
    const a = uuid(), b = uuid();
    assert.match(a, v4);
    assert.notEqual(a, b);
  } finally {
    Object.defineProperty(globalThis.crypto, "randomUUID", { value: orig, configurable: true });
  }
});

test("isChunkError recognises stale-build chunk failures only", () => {
  assert.ok(isChunkError(new Error("Loading chunk 2824 failed.\n(error: https://alienbook.io/_next/static/chunks/2824.js)")));
  assert.ok(isChunkError({ name: "ChunkLoadError", message: "" }));
  assert.ok(isChunkError("Failed to fetch dynamically imported module: https://x/y.js"));
  assert.ok(!isChunkError(new Error("crypto.randomUUID is not a function")));
  assert.ok(!isChunkError(undefined));
});

test("every unlaunched route answers 404 in the middleware", async () => {
  const { readFileSync } = await import("node:fs");
  const { NOT_LAUNCHED } = await import("@/components/shell/nav");
  const mw = readFileSync(new URL("../../src/middleware.ts", import.meta.url), "utf8");
  for (const r of NOT_LAUNCHED) assert.ok(mw.includes(`"${r}/:path*"`), `${r} is not gated`);
});

test("a missing module factory after a deploy counts as a stale build", () => {
  assert.equal(isChunkError({ name: "TypeError", message: "e[o] is not a function" }), true);
  assert.equal(isChunkError({ name: "TypeError", message: "post.map is not a function" }), false);
});
