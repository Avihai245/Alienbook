import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { Cards, briefHref, historyText, plainReply, searchIndex, sourcesOf, spoken, sseEvents, stripMarkers } from "../../supabase/functions/ali/lib";
import { blocks, inline, safeHref, withoutPartialMark } from "@/features/extras/ali/markdown";
import { siteIndex } from "@/features/extras/ali/site-index";
import { isLaunched } from "@/components/shell/nav";

const index = siteIndex();

test("the site index only points at pages that exist and are open", () => {
  assert.ok(index.length > 60);
  for (const i of index) {
    assert.match(i.href, /^\/[a-z]/, i.title);
    assert.ok(isLaunched(i.href.split("?")[0]), `${i.href} is not open`);
    const first = i.href.split(/[/?#]/)[1];
    assert.ok(existsSync(`src/app/(app)/${first}`) || existsSync(`src/app/${first}`) || existsSync(`src/app/(public)/${first}`) || existsSync(`src/app/(bare)/${first}`), `${i.href} has no page`);
  }
  assert.equal(new Set(index.map((i) => i.kind + i.title + i.href)).size, index.length);
});

test("searchIndex finds lineages, games and how-to pages", () => {
  assert.equal(searchIndex(index, "Pleiadian lineage", ["lineage"], 3)[0].title.toLowerCase().includes("pleiad"), true);
  assert.equal(searchIndex(index, "delete my account data", ["page"], 3).some((i) => i.href.startsWith("/settings")), true);
  assert.deepEqual(searchIndex(index, "zzqx", null, 5), []);
  assert.ok(searchIndex(index, "", ["game"], 5).every((i) => i.kind === "game"));
});

test("a page is one card, and only cards the answer shows are kept", () => {
  const c = new Cards();
  const a = c.add({ kind: "news", title: "A", href: "/wire/1" }), again = c.add({ kind: "news", title: "A", href: "/wire/1" }), b = c.add({ kind: "news", title: "B", href: "/wire/2" });
  assert.equal(a.id, again.id);
  assert.deepEqual(c.used(`x\n[[${b.id}]]\n[[${a.id}]]\n[[${b.id}]]\n[[c99]]`).map((x) => x.title), ["B", "A"]);
  assert.equal(stripMarkers("Hi\n\n[[c1]]\n\nyou"), "Hi\n\nyou");
});

test("brief links", () => {
  assert.equal(briefHref("wire:abc"), "/wire/abc");
  assert.equal(briefHref("archive:roswell"), "/atlas/archive/roswell");
  assert.equal(briefHref("lesson:ch:7"), "/channels/ch/db-7");
});

test("history tells the model what was shown", () => {
  const t = historyText("See\n[[c1]]", { cards: [{ id: "c1", kind: "news", title: "T", href: "/wire/1" }], actions: [{ id: "a1", kind: "follow", label: "Follow @x" }] });
  assert.match(t, /\(T: \/wire\/1\)/); assert.match(t, /offered a button: Follow @x/);
});

test("a public reply is plain, short and never tags Ali again", () => {
  assert.equal(plainReply("**Yes**, says @ali. [[c1]] ([nasa.gov](https://nasa.gov/x?utm_source=openai))"), "Yes, says Ali. https://nasa.gov/x");
  assert.ok(plainReply("Word. ".repeat(400)).length <= 900);
  assert.equal(spoken("**Hi** [there](https://a.b) [[c1]]"), "Hi there");
});

test("sources are unique, clean and web only", () => {
  const ann = (url: string) => ({ type: "url_citation", url, title: "T" });
  assert.deepEqual(sourcesOf([{ type: "message", content: [{ type: "output_text", annotations: [ann("https://a.b/?utm_source=openai"), ann("https://a.b/"), ann("javascript:alert(1)")] }] }]), [{ url: "https://a.b/", title: "T" }]);
});

test("sseEvents joins events split across chunks", async () => {
  const enc = new TextEncoder(), parts = ['event: x\r\ndata: {"a":', '1}\r\n\r\ndata: {"a":2}\n\ndata: [DONE]\n\n'];
  const body = new ReadableStream<Uint8Array>({ start(c) { for (const p of parts) c.enqueue(enc.encode(p)); c.close(); } });
  const got: unknown[] = [];
  for await (const e of sseEvents(body)) got.push(e.a);
  assert.deepEqual(got, [1, 2]);
});

test("markdown: blocks, cards and lists", () => {
  const b = blocks("# Title\nHello **you**\n\n- one\n- two\n\n[[c1]]\n[[c2]]\n\n1. a\n2. b\n\n|x|y|\n|--|--|\n|1|2|\n```\n<b>\n```");
  assert.deepEqual(b.map((x) => x.t), ["h", "p", "list", "cards", "list", "table", "code"]);
  assert.deepEqual(b[3], { t: "cards", ids: ["c1", "c2"] });
  assert.deepEqual(blocks("- [[c3]]"), [{ t: "cards", ids: ["c3"] }]);
  assert.deepEqual(blocks("Look at this [[c1]]"), [{ t: "p", s: "Look at this" }, { t: "cards", ids: ["c1"] }]);
  assert.equal(withoutPartialMark("See [[c"), "See ");
});

test("markdown: only safe links become links", () => {
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("//evil.com"), null);
  assert.equal(safeHref("/wire/1"), "/wire/1");
  assert.deepEqual(inline("a [x](javascript:1) **b** 2 * 3 * 4").map((x) => x.t), ["text", "text", "text", "bold", "text"]);
  assert.deepEqual(inline("see https://www.nasa.gov/a."), [{ t: "text", s: "see " }, { t: "link", s: "nasa.gov", href: "https://www.nasa.gov/a" }, { t: "text", s: "." }]);
});
