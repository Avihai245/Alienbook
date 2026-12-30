import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LENSES, ROULETTE, lensById, lensOf, lensTag, withoutLensTag } from "@/features/lens/lenses";
import { CANON, EYE_TRIS, SKIN_TRIS } from "@/features/lens/mesh";

test("every lens has a tag that leads back to it, and a share card", () => {
  const tags = new Set<string>();
  for (const l of LENSES) {
    if (l.id === "none") { assert.equal(lensTag("none"), ""); continue; }
    const tag = lensTag(l.id);
    assert.match(tag, /^#\w+$/); assert.ok(!tags.has(tag)); tags.add(tag);
    assert.equal(lensOf(`Hello\n\n${tag}`)?.id, l.id);
    assert.ok(existsSync(`public/lenses/${l.id}-card.jpg`), `${l.id} card`);
    if ("src" in l.thumb) assert.ok(existsSync(`public${l.thumb.src}`), l.thumb.src);
  }
});
test("the roulette only lands on beings the engine can paint", () => {
  for (const id of ROULETTE) assert.ok(lensById(id)?.look?.cover, id);
});
test("the lens hashtag is dropped from captions only at the end, other hashtags stay", () => {
  assert.equal(withoutLensTag("Good morning\n\n#ReptilianLens"), "Good morning");
  assert.equal(withoutLensTag("#GreyLens is my favourite"), "#GreyLens is my favourite");
  assert.equal(withoutLensTag("Night #sky"), "Night #sky");
  assert.equal(withoutLensTag("#UniverseLens"), "");
  assert.equal(lensOf("just #sky"), undefined); assert.equal(lensOf(null), undefined);
});
test("the face mesh is whole and the tracker loads the installed version", () => {
  assert.equal(CANON.length, 468 * 3);
  assert.ok([...SKIN_TRIS, ...EYE_TRIS].every((i) => i >= 0 && i < 468));
  const { dependencies } = JSON.parse(readFileSync("package.json", "utf8"));
  assert.ok(readFileSync("src/features/lens/tracker.ts", "utf8").includes(`VERSION = "${dependencies["@mediapipe/tasks-vision"]}"`));
});
