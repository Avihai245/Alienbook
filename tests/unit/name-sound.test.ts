import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { NAME_MAX, cleanName, nameSound, nameTrack, readNameSlug } from "@/features/creative/name-sound";
import { TRACKS } from "@/features/creative/sound-engine";

test("a name always sounds the same, whatever its capitals", () => {
  const a = nameSound("Maya")!, b = nameSound("  maya ")!;
  assert.deepEqual([a.notes, a.hz, a.voice, a.place, a.figure], [b.notes, b.hz, b.voice, b.place, b.figure]);
  assert.equal(a.notes.length, 4); assert.equal(a.notes[1], a.notes[3]);
  assert.notDeepEqual(a.notes, nameSound("Noam")!.notes);
});
test("names in any alphabet work, and notes stay on the scale", () => {
  for (const n of ["דניאל", "محمد", "Zoë", "Анна", "美咲", "O'Neil", "Jean-Luc", "Ö"]) {
    const s = nameSound(n)!; assert.ok(s, n); assert.ok(s.notes.length && s.notes.every((v) => Number.isInteger(v) && v >= 0 && v <= 8), n);
    assert.equal(readNameSlug(s.slug)!.name, s.name); assert.deepEqual(nameTrack(s).melody!.motif, s.notes);
  }
});
test("only names get through", () => {
  for (const n of ["", "   ", "123", "!!!", null, undefined]) assert.equal(nameSound(n), null);
  assert.equal(cleanName("<b>Al</b> http://x.co"), "bAlb httpxco"); assert.equal([...cleanName("a".repeat(90))!].length, NAME_MAX);
  assert.equal(readNameSlug("Al%3Cb%3E"), null); assert.equal(readNameSlug("%E0%A4%A"), null);
});
test("every sound has its place, small and large, and every name lands in one", () => {
  assert.equal(TRACKS.length, 60); // the opening line on /sound says sixty
  for (const t of TRACKS) for (const d of ["art", "full"]) assert.ok(existsSync(`public/sound/${d}/${t.id}.webp`), `${d}/${t.id}`);
  for (const n of "abcdefghijklmnopqrstuvwxyz") { const p = nameSound(n + "a")!.place; assert.ok(existsSync(`public/sound/full/${p}.webp`)); assert.ok(existsSync(`src/assets/og/sound/${p}.jpg`)); }
});
