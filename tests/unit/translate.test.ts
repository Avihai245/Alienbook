import { test } from "node:test";
import assert from "node:assert/strict";
import { scriptOf } from "@/features/posts/script";

test("scriptOf picks the dominant script", () => {
  assert.equal(scriptOf("שלום לכל היצורים ביקום #alien"), "he");
  assert.equal(scriptOf("Hello every being in the universe"), "latin");
  assert.equal(scriptOf("Привет всем существам"), "ru");
  assert.equal(scriptOf("✨🛸"), null);
  assert.equal(scriptOf("ok"), null);
});
