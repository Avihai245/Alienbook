import { test } from "node:test";
import assert from "node:assert/strict";
import * as lib from "@/features/academy/content/library";
import { paragraphs } from "@/features/academy/content/index";
import { blocks } from "@/features/briefs/text";
import { READINGS } from "@/features/readings/readings";
import { lessonParts, readingBlocks, readingParts } from "@/features/listen/items";
import { fingerprint, forEar, parts, perform, startTimes } from "@/features/listen/script";
import { chunksOf, rankVoices, voiceLabel } from "@/features/listen/voices";

const lessons = Object.values(lib).flatMap((c) => c.lessons);

test("written marks become spoken words", () => {
  assert.equal(forEar("A **bold** and *soft* word, see https://x.io/a"), "A bold and soft word, see");
  assert.equal(forEar("records from 1952–2016"), "records from 1952 to 2016");
  assert.equal(forEar("evidence—people’s accounts—not a finding"), "evidence, people’s accounts, not a finding");
  assert.equal(forEar("c. 130 BCE, ~72 years at 90 km/h"), "around 130 BCE, about 72 years at 90 kilometres per hour");
  assert.equal(forEar("throw them to the wind. […] So that we"), "throw them to the wind. … So that we");
  assert.equal(forEar("[laughs] a text cannot direct the voice"), "laughs a text cannot direct the voice");
});

test("every lesson part points at its own block on the page", () => {
  for (const l of lessons) {
    const page = paragraphs(l.body), ps = lessonParts(l);
    assert.equal(blocks(l.body).length, page.length, l.id);
    for (const p of ps.slice(1)) assert.ok(p.text.startsWith(forEar(page[Number(p.at)].replace(/^## /, "")).replace(/[,;:]$/, "")), `${l.id}: ${p.text.slice(0, 40)}`);
    for (const p of ps) assert.doesNotMatch(p.text, /[*#[\]]|https?:/, `${l.id}: ${p.text}`);
  }
});

test("document parts match the numbers the page uses", () => {
  for (const r of READINGS) {
    const n = readingBlocks(r), ps = readingParts(r), at = (i: number) => ps.find((p) => p.at === String(i))?.text;
    assert.equal(at(n.story), "The story behind it.");
    assert.equal(at(n.unknown), "What nobody knows yet.");
    assert.equal(at(n.unknown + r.unknown.length)?.slice(0, 10), forEar(r.unknown.at(-1)!).slice(0, 10), r.id);
    if (r.lines?.length) assert.equal(at(n.said + r.lines.length)?.slice(0, 10), forEar(r.lines.at(-1)!.en).slice(0, 10), r.id);
  }
});

test("an article is read with its summary and question, without its record-keeping lines", () => {
  const ps = parts({ title: "Brazil orders", lede: "A 2010 order.", body: "Ledger: documented\nEra: modern\n\n## What it is\nThe order", question: "Why then?" });
  assert.deepEqual(ps.map((p) => [p.at, p.text]), [["title", "Brazil orders."], ["lede", "A 2010 order."], ["1", "What it is."], ["2", "The order."], ["q", "Why then?"]]);
});

test("directions go only to models that follow them, and parts start where their text starts", () => {
  const ps = lessonParts(lessons[0]);
  const v4 = perform(ps, true), v2 = perform(ps, false);
  assert.match(v4.text, /^\[warmly\] /);
  assert.doesNotMatch(v2.text, /\[/);
  v4.offsets.forEach((o, i) => assert.ok(v4.text.slice(o, o + ps[i].text.length + 30).includes(ps[i].text.slice(0, 20))));
});

test("start times come from the voice service, or from the share of the text", () => {
  assert.deepEqual(startTimes([0, 2], 4, [0, 0.5, 1.25, 2], 3), [0, 1.25]);
  assert.deepEqual(startTimes([0, 2], 4, undefined, 3), [0, 1.5]);
  assert.deepEqual(startTimes([0, 5], 10, [0, 1], 20), [0, 10]);
});

test("a recording stops matching when the words change", async () => {
  const a = await fingerprint(parts({ title: "T", body: "One." })), b = await fingerprint(parts({ title: "T", body: "Two." }));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
});

test("the best device voice comes first and joke voices are left out", () => {
  const v = (name: string, lang = "en-US", d = false) => ({ name, lang, default: d, localService: true });
  const list = rankVoices([v("Albert", "en-US", true), v("Samantha"), v("Google US English"), v("Thomas", "fr-FR"), v("Microsoft Ava Online (Natural) - English (United States)"), v("Bad News")]);
  assert.deepEqual(list.map((x) => voiceLabel(x.name)), ["Ava (Natural)", "US English", "Samantha"]);
  assert.equal(rankVoices([v("Carmit", "he-IL")]).length, 1);
});

test("long parts are cut at sentences and nothing is lost", () => {
  const text = lessonParts(lessons[0]).map((p) => p.text), out = chunksOf(text);
  text.forEach((t, i) => assert.equal(out.filter((c) => c.p === i).map((c) => c.text).join(" "), t));
});
