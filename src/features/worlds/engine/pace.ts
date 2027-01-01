// How sharp the picture is. It starts at the full sharpness of your screen. Only when the device really cannot keep up
// does it give something away, the things you notice least first, and it takes them back when it can.
export type Step = { ratio: number; bloom: boolean; mirror: boolean; shadows: boolean; ao: boolean };
/** Frames in one measurement, and how long after an arrival nothing is measured: loading always stutters. */
const FRAMES = 90, SETTLE = 6, SLOW = 0.027, FINE = 0.0205, CALM = 3;

/** The full sharpness of a screen: up to two dots for every CSS pixel, as long as the picture stays within what a card can fill. */
export function sharpest(dpr: number, w: number, h: number, high: boolean) { const most = Math.sqrt((high ? 7.4e6 : 3e6) / Math.max(1, w * h)); return Math.max(Math.min(dpr || 1, 1), Math.min(dpr || 1, 2, most)); }
/** What is given away, in this order. */
export function steps(best: number, high: boolean): Step[] {
  const l: Step[] = [{ ratio: best, bloom: true, mirror: true, shadows: true, ao: high }], add = (q: Partial<Step>) => { const a = l[l.length - 1], b = { ...a, ...q }; b.ratio = Math.min(a.ratio, b.ratio); if (JSON.stringify(a) !== JSON.stringify(b)) l.push(b); };
  add({ ratio: Math.max(1.5, best * 0.8) }); if (high) add({ ao: false }); if (high) add({ mirror: false }); add({ ratio: 1.25 }); if (high) add({ bloom: false }); add({ ratio: 1 }); add({ shadows: false }); add({ ratio: 0.85 }); return l;
}
export class Pace {
  private list: Step[]; private i = 0; private run: number[] = []; private wait = SETTLE; private calm = 0; private clock = 0; private tried = { at: -1, i: -1, rest: 20 };
  private high: boolean;
  constructor(best: number, high: boolean) { this.high = high; this.list = steps(best, high); }
  get now() { return this.list[this.i]; }
  /** Another window size, or another screen. */
  fit(best: number) { const s = steps(best, this.high); if (s.length === this.list.length && s[0].ratio === this.list[0].ratio) return; this.i = Math.min(this.i, s.length - 1); this.list = s; }
  /** A new place: what was slow there need not be slow here. */
  settle() { this.run = []; this.wait = SETTLE; this.calm = 0; }
  /** One frame took this long. Answers true when something has to change. */
  frame(s: number): boolean {
    if (s > 0.5) return false; this.clock += s; if (this.wait > 0) { this.wait -= s; return false; }
    this.run.push(s); if (this.run.length < FRAMES) return false; const mid = [...this.run].sort((a, b) => a - b)[FRAMES >> 1]; this.run = [];
    if (mid > SLOW) { this.calm = 0; if (this.i >= this.list.length - 1) return false; if (this.tried.i === this.i && this.clock - this.tried.at < 15) this.tried.rest = Math.min(600, this.tried.rest * 3); this.tried.at = this.clock; this.i++; return true; }
    if (mid > FINE || this.i === 0) { this.calm = 0; return false; }
    if (++this.calm < CALM || this.clock - this.tried.at < this.tried.rest) return false;
    this.calm = 0; this.i--; this.tried.at = this.clock; this.tried.i = this.i; return true;
  }
}
