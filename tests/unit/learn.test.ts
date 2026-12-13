import { test } from "node:test";
import assert from "node:assert/strict";
import { PATHS } from "@/features/learn/paths";
import { TIMELINE } from "@/features/atlas/timeline";
import { ARCHIVE } from "@/features/atlas/archive";
import { timelineSlug } from "@/features/briefs/slug";
import { blocks } from "@/features/briefs/text";

const REF = /^(wire|archive|timeline|lesson|atlas):[A-Za-z0-9_.:-]{1,120}$/;

test("every path step is a valid learning ref that points at real content", () => {
  const tl = new Set(TIMELINE.map((e) => `timeline:${timelineSlug(e)}`));
  const ar = new Set(ARCHIVE.map((a) => `archive:${a.id}`));
  for (const p of PATHS) {
    assert.ok(p.steps.length >= 4, p.id);
    for (const s of p.steps) {
      assert.match(s.ref, REF, s.ref);
      if (s.ref.startsWith("timeline:")) assert.ok(tl.has(s.ref), `missing timeline ${s.title}`);
      if (s.ref.startsWith("archive:")) assert.ok(ar.has(s.ref), `missing archive ${s.ref}`);
    }
  }
});

test("timeline slugs are unique and fit the brief ref format", () => {
  const slugs = TIMELINE.map(timelineSlug);
  assert.equal(new Set(slugs).size, slugs.length);
  for (const s of slugs) assert.match(`timeline:${s}`, /^(timeline):[A-Za-z0-9_.:-]{1,90}$/);
});

test("brief bodies split into headings and paragraphs", () => {
  const b = blocks("## What happened\nLine one\nline two.\n\nNext para.\n## Why it matters\nBecause.");
  assert.deepEqual(b.map((x) => x.kind), ["h", "p", "p", "h", "p"]);
  assert.equal(b[1].text, "Line one line two.");
});
