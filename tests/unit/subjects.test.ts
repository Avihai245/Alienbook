import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { SUBJECTS, subjectOf } from "@/features/subjects/subjects";

test("the subjects in the app and in the database are the same list", () => {
  const sql = readFileSync("supabase/migrations/20270102100000_every_subject.sql", "utf8");
  const check = sql.match(/communities_subject_check check \(subject in \(([^)]+)\)/)![1];
  assert.deepEqual([...check.matchAll(/'([a-z-]+)'/g)].map((m) => m[1]).sort(), SUBJECTS.map((s) => s.slug).sort());
});
test("every subject has a picture or an icon, and its suggestions pass the Create form", () => {
  for (const s of SUBJECTS) {
    assert.ok(s.pic ? existsSync(`public/rooms/${s.pic}.webp`) : s.icon, s.slug);
    assert.ok(s.desc.length >= 10 && s.desc.length <= 500 && s.name.length <= 40);
    for (const n of s.names) assert.ok(n.length >= 3 && n.length <= 60);
  }
  assert.equal(subjectOf("nope"), null);
});
