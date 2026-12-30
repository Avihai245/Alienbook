import { test } from "node:test";
import assert from "node:assert/strict";
import { TRACKS, breathAt } from "@/features/creative/sound-engine";
import { ARCADE, GAMES, GAME_BY_KEY, MIND_GAMES, mindGameOfDay } from "@/features/extras/games/catalog";
import { choose } from "@/features/learn/pick";
import { stripVideo } from "@/lib/strip-video";
import { authHref } from "@/features/auth/links";

test("4-7-8 breath: rises for four seconds, holds for seven, falls for eight, then starts again", () => {
  const b: [number, number, number] = [4, 7, 8];
  assert.deepEqual([0, 3.9, 4, 10.9, 11, 18.9, 19].map((t) => breathAt(b, t).phase), ["in", "in", "hold", "hold", "out", "out", "in"]);
  assert.equal(breathAt(b, 0).full, 0);
  assert.equal(breathAt(b, 7).full, 1);
  assert.ok(breathAt(b, 18.99).full < 0.01);
  assert.equal(breathAt([5, 0, 5], 5).phase, "out");          // no hold: straight from in to out
});

test("tracks that name a breathing rhythm really have one", () => {
  for (const t of TRACKS.filter((x) => /breath/i.test(x.title))) assert.ok(t.breath, t.title);
});

test("the ten mind games exist, rotate daily and do not repeat in the arcade", () => {
  assert.equal(MIND_GAMES.length, 10);
  for (const [k] of MIND_GAMES) assert.ok(GAME_BY_KEY.has(k), k);
  assert.equal(ARCADE.length + MIND_GAMES.length, GAMES.length);
  assert.equal(new Set(Array.from({ length: 10 }, (_, i) => mindGameOfDay(i * 864e5).key)).size, 10);
});

test("today's pick stays the same after it is read, so the day can be completed", () => {
  const pool = [{ ref: "a" }, { ref: "b" }, { ref: "c" }], read = new Set(["a"]);
  const first = choose(undefined, pool, (x) => !read.has(x.ref));
  assert.equal(first?.ref, "b"); read.add("b");
  assert.equal(choose(first?.ref, pool, (x) => !read.has(x.ref))?.ref, "b");
  assert.equal(choose("gone", pool, (x) => !read.has(x.ref))?.ref, "c");
  assert.equal(choose(undefined, [], () => true), undefined);
});

const box = (type: string, body: Uint8Array | string) => {
  const b = typeof body === "string" ? new TextEncoder().encode(body) : body, out = new Uint8Array(8 + b.length);
  new DataView(out.buffer).setUint32(0, out.length); out.set(new TextEncoder().encode(type), 4); out.set(b, 8); return out;
};
const join = (...xs: Uint8Array[]) => { const out = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of xs) { out.set(x, o); o += x.length; } return out; };

test("a phone video loses its location but keeps its size, its frames and their positions", async () => {
  const gps = "+48.8577+002.2950/";
  const file = join(box("ftyp", "qt  "), box("mdat", "FRAMES"), box("moov", join(box("mvhd", "head"), box("trak", join(box("tkhd", "t"), box("udta", gps))), box("udta", box("axyz", gps)), box("meta", gps))));
  const clean = await stripVideo(new Blob([file], { type: "video/quicktime" }));
  const text = await clean.text();
  assert.equal(clean.size, file.length);
  assert.equal(clean.type, "video/quicktime");
  assert.ok(!text.includes("48.8577"));
  for (const keep of ["FRAMES", "mvhd", "tkhd"]) assert.ok(text.includes(keep), keep);
  assert.equal(text.indexOf("FRAMES"), new TextDecoder().decode(file).indexOf("FRAMES"));
});
test("a file that is not a readable video is refused, not passed through", async () => {
  await assert.rejects(stripVideo(new Blob(["not a video at all"], { type: "video/mp4" })));
});

test("guests come back to the page they were on, never to another site", () => {
  assert.equal(authHref("signup", "/post/1?x=2"), "/auth?mode=signup&next=%2Fpost%2F1%3Fx%3D2");
  assert.ok(!authHref("signup", "//evil.example").includes("evil"));
});
