import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { QUESTIONS, cleanAnswers, firstOpen } from "@/features/census/questions";

test("the questions on screen are the ones the database accepts", () => {
  const file = readdirSync("supabase/migrations").find((f) => f.endsWith("_truth_census.sql"))!;
  const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
  const db = Object.fromEntries([...sql.matchAll(/^\s+\('([a-z_]+)',\s+array\[([^\]]+)\]\)/gm)].map((m) => [m[1], m[2].split(",").map((c) => c.trim().replace(/'/g, ""))]));
  assert.deepEqual(db, Object.fromEntries(QUESTIONS.map((q) => [q.id, q.choices.map((c) => c.id)])));
});

test("every poll figure names its source and fits its question", () => {
  for (const q of QUESTIONS) {
    if (!q.poll) continue;
    assert.match(q.poll.url, /^https:\/\//, q.id);
    assert.match(q.poll.by, /20\d\d/, `${q.id}: no date`);
    let sum = 0;
    for (const [k, v] of Object.entries(q.poll.percent)) {
      assert.ok(q.choices.some((c) => c.id === k), `${q.id}: ${k} is not a choice`);
      assert.ok(q.poll.finding.includes(`${v}%`) || Object.keys(q.poll.percent).length > 1, `${q.id}: the sentence and the bar differ`);
      sum += v;
    }
    assert.ok(sum <= 101, q.id);
  }
});

test("stored answers are checked before use", () => {
  assert.deepEqual(cleanAnswers({ seen: "yes", identity: "admin", nope: "yes", exist: 3 }), { seen: "yes" });
  for (const bad of [null, undefined, "x", 4, []]) assert.deepEqual(cleanAnswers(bad), {});
  assert.equal(firstOpen({}), 0);
  assert.equal(firstOpen({ [QUESTIONS[0].id]: "yes" }), 1);
  assert.equal(firstOpen(Object.fromEntries(QUESTIONS.map((q) => [q.id, q.choices[0].id]))), QUESTIONS.length);
});
