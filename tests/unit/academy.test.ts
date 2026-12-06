import { test } from "node:test";
import assert from "node:assert/strict";
import * as lib from "@/features/academy/content/library";
import { takeaways, wordCount } from "@/features/academy/content/index";

const courses = Object.values(lib);
// Every lesson id that existed before v2: progress rows reference them.
const LEGACY = "aa1 aa2 aa3 aa4 om1 om2 om3 fl1 fl2 fl3 sg1 sg2 sg3 sg4 hl1 hl2 hl3 hl4 cp1 cp2 cp3 cp4 dl1 dl2 dl3 sf1 sf2 sf3 sf4 cm1 cm2 cm3 cm4 ii1 ii2 ii3 ds1 ds2 ds3 ds4 cb1 cb2 cb3 cb4 cb5 an1 an2 an3 an4 wm1 wm2 wm3 wm4 oh1 oh2 oh3 oh4".split(" ");

test("all legacy lesson ids still exist, once", () => {
  const ids = courses.flatMap((c) => c.lessons.map((l) => l.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of LEGACY) assert.ok(ids.includes(id), `missing ${id}`);
});

test("lessons are full lessons with a practice and a question", () => {
  for (const c of courses) for (const l of c.lessons) {
    assert.ok(wordCount(l.body) >= 280, `${l.id} has ${wordCount(l.body)} words`);
    assert.match(l.body, /## Practice/, `${l.id} has no practice`);
    assert.match(l.body, /\*Question to carry:\*/, `${l.id} has no question`);
    assert.ok(takeaways(l.body).length >= 2, `${l.id} has too few takeaways`);
  }
});

test("headings are their own blocks and takeaways are just heading names", async () => {
  const { paragraphs } = await import("@/features/academy/content/index");
  for (const c of courses) for (const l of c.lessons) {
    for (const p of paragraphs(l.body)) if (p.startsWith("## ")) assert.ok(!p.includes("\n") && p.length < 80, `${l.id}: heading block too long: ${p.slice(0, 60)}`);
    for (const t of takeaways(l.body)) assert.ok(t.length < 80, `${l.id}: takeaway is not a heading: ${t.slice(0, 60)}`);
  }
});
