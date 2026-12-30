import test from "node:test";
import assert from "node:assert/strict";
import { openGraphics } from "../../src/features/worlds/engine/context";

type Attrs = { antialias?: boolean };
/** A canvas that answers each request for graphics with what `answer` says. */
function canvas(answer: (n: number, a: Attrs) => boolean) {
  let n = 0; const gl = { isContextLost: () => false };
  const c = Object.assign(new EventTarget(), { getContext: (_: string, a: Attrs) => (answer(n++, a) ? gl : null) });
  return { c: c as unknown as HTMLCanvasElement, asked: () => n };
}

test("graphics that are given at once are the full ones", async () => {
  const x = canvas(() => true), r = await openGraphics(x.c, undefined, [0]);
  assert.ok(r.gl); assert.equal(r.full, true); assert.equal(x.asked(), 1);
});
test("a browser that only gives a lighter setting still gets the game", async () => {
  const r = await openGraphics(canvas((_, a) => !a.antialias).c, undefined, [0]);
  assert.ok(r.gl); assert.equal(r.full, false);
});
test("a browser that refuses for a moment is asked again", async () => {
  const r = await openGraphics(canvas((n) => n >= 3).c, undefined, [0, 1]);
  assert.ok(r.gl); assert.equal(r.full, true);
});
test("a browser that always refuses gets a reason, and leaving stops the asking", async () => {
  const r = await openGraphics(canvas(() => false).c, undefined, [0, 1]);
  assert.equal(r.gl, null); assert.ok(!r.gl && r.why.length > 0);
  const x = canvas(() => false); await openGraphics(x.c, () => true, [0]); assert.equal(x.asked(), 0);
});
