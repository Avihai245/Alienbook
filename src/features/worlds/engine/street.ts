// The law of the street, for everybody who does not play: where a zebra crossing lies, when it is safe to walk over it,
// where a car has to stop, and who goes first where there are no lights.
import type { CityMap, Edge } from "./citymap";

type Net = Pick<CityMap, "edges" | "at" | "lights" | "light" | "hasFoot">;
/** How far the corner of a crossing reaches into a street. The same number the paint on the road uses. */
export const mouth = (e: Edge, node: number) => (node === e.a ? Math.max(0, e.cut[0], e.cut[1]) : Math.max(0, e.cut[2], e.cut[3]));
/** Is there a zebra at this end of a street? */
export const striped = (e: Edge, node: number) => e.kind > 0 && e.kind < 7 && mouth(e, node) > 0.6 && e.len - mouth(e, e.a) - mouth(e, e.b) > 16;
/** Where people walk over at this end: metres along the street. */
export const zebra = (e: Edge, node: number) => { const d = Math.min(e.len * 0.45, mouth(e, node) + (striped(e, node) ? 2.45 : 1.5)); return node === e.a ? d : e.len - d; };
/** How far the middle of a car is from where it has to stand, when it is `left` metres from the crossing. */
export const toLine = (e: Edge, node: number, left: number) => left - mouth(e, node) - (striped(e, node) ? 8 : 4);
/** How long it takes to walk over. */
export const walkTime = (e: Edge) => (e.w + 2.4) / 1.55;

/** A car on its way to a crossing. */
export type Coming = { id: object; node: number; e: number; /** Metres to the line. */ d: number; v: number; /** It turns left there. */ left: boolean };
export class Street {
  t = 0; private walked = new Map<number, number>(); private taken = new Map<number, { id: object; e: number; until: number }>(); coming = new Map<object, Coming>(); private net: Net;
  constructor(net: Net) { this.net = net; }
  private key(e: Edge, node: number) { return e.i * 2 + (node === e.a ? 0 : 1); }
  /** Somebody is on this zebra, or has a foot on it. */
  walk(e: Edge, node: number, secs = 0.5) { const k = this.key(e, node); this.walked.set(k, Math.max(this.walked.get(k) ?? 0, this.t + secs)); }
  busy(e: Edge, node: number) { return (this.walked.get(this.key(e, node)) ?? -1) > this.t; }
  /** May somebody walk over this end of a street now? `waited` is how long they have stood at the kerb. */
  mayWalk(e: Edge, node: number, waited: number) {
    if (this.net.lights.get(node)?.has(e.i)) return this.net.light(node, e.i, this.t) === 2 && this.net.light(node, e.i, this.t + walkTime(e)) === 2;
    if (this.busy(e, node) && waited > 0.4) return true;
    for (const c of this.coming.values()) if (c.node === node && c.e === e.i && c.d < 6 + c.v * 2.2 && c.d > -6 && c.v > 1.5) { if (waited > 1.2) this.walk(e, node, 0.4); return false; }
    return waited > 0.5;
  }
  /** Must this car stop at its line? */
  stop(c: Coming): boolean {
    const e = this.net.edges[c.e], brakes = (c.v * c.v) / 9; if (c.d < -1.6) return false; if (this.busy(e, c.node) && c.d > brakes - 3) return true; const m = this.net.lights.get(c.node);
    if (m?.has(c.e)) {
      const l = this.net.light(c.node, c.e, this.t); if (l === 2) return true; if (l === 1) return c.d > brakes; if (!c.left) return false;
      for (const o of this.coming.values()) if (o.id !== c.id && o.node === c.node && o.e !== c.e && !o.left && m.get(o.e) === m.get(c.e) && o.v > 3 && o.d > -14 && o.d < 24) return true; return false;
    }
    let n = 0; for (const i of this.net.at[c.node]) if (this.net.edges[i].kind < 7) n++; if (n < 3 || c.d > 14) return false; const q = this.taken.get(c.node);
    if (q && q.until > this.t && q.id !== c.id && q.e !== c.e) return true;
    if (!q || q.until <= this.t || q.id === c.id) { for (const o of this.coming.values()) if (o.id !== c.id && o.node === c.node && o.e !== c.e && this.net.edges[o.e].kind < e.kind && o.v > 3 && o.d > -10 && o.d < 22) return true; if (c.d < 9) this.taken.set(c.node, { id: c.id, e: c.e, until: this.t + 2.6 }); }
    return false;
  }
}
