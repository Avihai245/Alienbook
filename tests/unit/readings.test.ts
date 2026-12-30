import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { base60, feedReadings, fromMarks, GREEK_VENUS, READINGS, readingById, readingsAbout, thirdSide } from "@/features/readings/readings";
import { CROSSINGS } from "@/features/readings/crossings";
import { DESK } from "@/features/guides/guides";
import { entries } from "@/features/atlas/entries";
import { topicBySlug } from "@/features/topics/topics";

test("every reading has a photograph on disk, a credit, a source, a Guide and working links", () => {
  assert.equal(new Set(READINGS.map((r) => r.id)).size, READINGS.length);
  for (const r of READINGS) {
    assert.ok(existsSync(new URL(`../../public${r.photo.src}`, import.meta.url)), r.id);
    assert.ok(r.photo.w > 0 && r.photo.h > 0 && r.photo.credit && r.photo.licence && /^https:/.test(r.photo.page), r.id);
    if (/^CC/.test(r.photo.licence)) assert.ok(r.photo.licenceUrl, `${r.id} needs its licence link`);
    assert.ok(r.sources.length && r.unknown.length, r.id);
    assert.ok(DESK[r.keeper], `${r.id}: ${r.keeper}`);
    for (const l of r.lines ?? []) if (l.box) assert.ok(l.box[0] + l.box[2] <= 100 && l.box[1] + l.box[3] <= 100, `${r.id}: ${l.en}`);
    for (const l of r.links ?? []) {
      const topic = /^\/atlas\/t\/(.+)$/.exec(l.href);
      assert.ok(topic ? topicBySlug(topic[1]) : entries("timeline").some((e) => e.ref.startsWith(l.href)), `${r.id}: ${l.href}`);
    }
  }
});

test("an unread script never carries a translation", () => {
  for (const r of READINGS.filter((x) => x.readBy === "open")) assert.ok(!r.lines?.some((l) => l.src), r.id);
});

test("the Babylonian numbers are what the page says they are", () => {
  assert.equal(base60([1, 59]), 119);
  assert.equal(base60([3, 31, 49]), 12709);
  assert.equal(thirdSide(119, 169), 120);
  assert.equal(thirdSide(12709, 18541), 13500);
  assert.equal(thirdSide(56, 53), null);
  assert.deepEqual(readingById("plimpton-322")!.check!.bad!.map((i) => i + 1), [2, 9, 13, 15]);
});

test("the plaque's marks match the planets within half a percent", () => {
  assert.equal(fromMarks("II-I-"), 26);
  for (const [name, , read, real] of readingById("pioneer-plaque")!.check!.rows) assert.ok(Math.abs(+read - +real) <= Math.max(1, +real * 0.005), name);
});

test("crossings point at real readings, and the Greek Venus cycle is computed", () => {
  for (const c of CROSSINGS) for (const id of c.ids) assert.ok(readingById(id), `${c.id}: ${id}`);
  assert.ok(Math.abs(GREEK_VENUS - 583.92) < 0.1);
});

test("the feed starts somewhere new each day and shows each reading once", () => {
  const a = feedReadings(20000), b = feedReadings(20001);
  assert.equal(new Set(a.map((r) => r.id)).size, READINGS.length);
  assert.notEqual(a[0].id, b[0].id);
  assert.ok(readingsAbout("/atlas/t/roswell").some((r) => r.id === "roswell-1947"));
});
