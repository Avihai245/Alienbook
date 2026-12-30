import assert from "node:assert/strict";
import { test } from "node:test";
import { HELLO, QUESTIONS, answerOf, answersHref, questionOf } from "../../src/features/prompts/questions";
import { wrapLines } from "../../src/features/share/wrapLines";

test("the question is the same all day and changes the next day", () => {
  const d = Date.UTC(2027, 0, 5);
  assert.equal(questionOf(d), questionOf(d + 86_399_000));
  assert.notEqual(questionOf(d + 86_400_000), questionOf(d));
});

test("every question has its own hashtag", () => {
  const tags = [HELLO, ...QUESTIONS].map((x) => x.tag.toLowerCase());
  assert.equal(new Set(tags).size, tags.length);
  for (const t of tags) assert.match(t, /^[a-z]+$/);
});

test("an answer is linked to its question and its text stays clean", () => {
  const q = QUESTIONS[0];
  assert.deepEqual(answerOf(`The cat.\n\n#${q.tag}`), { question: q, text: "The cat." });
  assert.deepEqual(answerOf(`#${q.tag.toLowerCase()}`), { question: q, text: "" });
  assert.equal(answerOf(`#${q.tag} is my favourite`), null);
  assert.equal(answerOf("just a #photo"), null);
  assert.equal(answerOf(null), null);
  assert.equal(answersHref(q), `/explore?q=%23${q.tag}`);
});

test("text on the story picture wraps, keeps line breaks, splits links and cuts long text", () => {
  const w = (s: string) => s.length;
  assert.deepEqual(wrapLines(w, "one two three\nfour", 8, 9), ["one two", "three", "four"]);
  assert.deepEqual(wrapLines(w, "aaaaaaaaaaaa", 5, 9), ["aaaaa", "aaaaa", "aa"]);
  const l = wrapLines(w, "one two three four five six", 8, 2);
  assert.equal(l.length, 2);
  assert.ok(l[1].endsWith("…"));
});
