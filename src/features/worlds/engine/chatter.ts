// The voices of the street: words over heads, people who stop for a word with each other, and the one you talk to.
import * as THREE from "three";
import { bark, call, duet, type Cue, type Scene } from "../talk";
import { isBad, opinion, type Minds, type Word } from "../minds";
import type { Ctx, Life, Person } from "./life";

type Head = { pos: { x: number; y: number; z: number }; tall?: number };
type Bubble = { who: Head; text: string; t: number; el: HTMLElement | null };
const AT = new THREE.Vector3();
/** How long a line stays: time to read it. */
export const readFor = (text: string) => 1.7 + text.length * 0.052;

export class Chatter {
  private list: Bubble[] = []; private els: HTMLElement[] = []; private wait = 3; private said: string[] = []; private next: { at: number; who: Person; text: string }[] = []; private t = 0; private passed = new Map<Person, number>();
  /** The person you talk to says nothing by the way. */ busy: Person | null = null;
  constructor(host: HTMLElement, private r: () => number) { for (let i = 0; i < 3; i++) { const el = document.createElement("p"); el.className = "ew-say"; el.style.display = "none"; host.append(el); this.els.push(el); } }
  say(who: Head, text: string) { this.list = this.list.filter((b) => b.who !== who); if (this.list.length > 2) this.list.shift(); this.list.push({ who, text, t: readFor(text), el: null }); this.said.push(text); if (this.said.length > 48) this.said.shift(); }
  /** A fresh line for a moment: not one you have just heard. */
  line(cue: Cue, p: Person, life: Life, s: Scene, did: Parameters<typeof bark>[3] = null) { let l = ""; for (let i = 0; i < 6; i++) { l = bark(cue, life.who(p), s, did); if (!this.said.includes(l)) break; } return l; }
  quiet() { this.list = []; this.next = []; }
  /** Who says something now. Gives back the person who greeted or feared you, if any. */
  tick(dt: number, life: Life, c: Ctx, s: Scene, minds: Minds, word: Word, karma: number, today: number, cam: THREE.Camera) {
    this.t += dt; for (const b of this.list) b.t -= dt; this.list = this.list.filter((b) => b.t > 0 && !(b.who as Partial<Person>).gone); this.wait -= dt;
    for (const n of this.next) if (n.at <= this.t && !n.who.gone && n.who.fear <= 0) this.say(n.who, n.text); this.next = this.next.filter((n) => n.at > this.t);
    const v = Math.hypot(c.meVel.x, c.meVel.z), R = c.mode === "foot" ? 15 : c.mode === "car" ? 13 : 0; if (!R) return; const here = life.awake().filter((p) => p !== this.busy && Math.hypot(p.pos.x - c.me.x, p.pos.z - c.me.z) < R && Math.abs(p.pos.y - c.me.y) < 4);
    if (c.mode === "car" && v > 8) { for (const p of here) if (p.pos.distanceTo(c.me) < 3.6 && this.t - (this.passed.get(p) ?? -99) > 20) { this.passed.set(p, this.t); if (this.passed.size > 60) this.passed.clear(); this.say(p, this.line("near", p, life, s)); return; } if (v > 11) return; }
    if (this.wait > 0 || this.list.length > 1) return; this.wait = 1.6 + this.r() * 3.4;
    const seen = here.filter((p) => p.fear <= 0 && !p.stop && !this.list.some((b) => b.who === p) && !this.next.some((n) => n.who === p) && AT.set(p.pos.x, p.pos.y + 1.6, p.pos.z).project(cam).z < 1 && Math.abs(AT.x) < 0.9 && Math.abs(AT.y) < 0.95); if (!seen.length) return; const p = seen[Math.floor(this.r() * seen.length)];
    const o = opinion(minds, word, s.world, life.who(p).id, karma, today); if (c.heat >= 1) { this.say(p, this.line("chase", p, life, s)); return; }
    if (o.like <= -30 && o.did && isBad(o.did) && o.why === "self") { this.say(p, this.line("bad", p, life, s, o.did)); if (c.mode === "foot") p.fear = 3.5; return; }
    if (o.like >= 18 && o.why === "self") { this.say(p, this.line("friend", p, life, s)); p.act = { k: "wave", t: 0 }; p.stop = { t: 2.6, at: c.me }; return; }
    if (p.walk?.wait !== undefined) { this.say(p, this.line("kerb", p, life, s)); return; } if (c.mode === "ship") return; const k = this.r();
    if (k < 0.24) { const q = here.find((x) => x !== p && !x.stop && x.fear <= 0 && x.walk && p.walk && x.walk.e === p.walk.e && x.walk.side === p.walk.side && !x.walk.over && !p.walk.over && x.pos.distanceTo(p.pos) < 11); if (q) { const d = duet(this.r, this.said); let at = this.t + 1.6, all = 2; d.forEach((text, i) => { this.next.push({ at, who: i % 2 ? q : p, text }); at += readFor(text) * 0.85; all += readFor(text); }); p.stop = { t: all, at: q.pos }; q.stop = { t: all, at: p.pos, near: 1.25 }; this.wait = all; return; } }
    if (k < 0.36) { let at = this.t; for (const text of call(this.r, this.said)) { this.next.push({ at, who: p, text }); at += readFor(text) + 0.5; } this.wait = 5; return; }
    this.say(p, this.line("idle", p, life, s));
  }
  /** Puts the words over the heads. */
  show(cam: THREE.Camera, w: number, h: number, eye: THREE.Vector3, off = false) {
    const taken: [number, number][] = []; this.els.forEach((el, i) => {
      const b = off ? null : this.list[i]; if (!b) { if (el.style.display !== "none") el.style.display = "none"; return; } AT.set(b.who.pos.x, b.who.pos.y + (b.who.tall ?? 1.75) + 0.28, b.who.pos.z); const d = AT.distanceTo(eye); AT.project(cam); if (AT.z > 1 || d > 34 || Math.abs(AT.x) > 1.05 || Math.abs(AT.y) > 1.1) { el.style.display = "none"; return; }
      if (el.textContent !== b.text) el.textContent = b.text; const half = Math.min(130, w * 0.34), x = Math.max(half + 8, Math.min(w - half - 8, (AT.x * 0.5 + 0.5) * w)); let y = Math.max(h < 500 ? 96 : 150, Math.min(h * 0.72, (-AT.y * 0.5 + 0.5) * h)); for (const [a, c] of taken) if (Math.abs(a - x) < half * 2 && Math.abs(c - y) < 58) y = c - 60; taken.push([x, y]);
      el.style.display = ""; el.style.opacity = String(Math.min(1, b.t * 3)); el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${Math.max(0.82, Math.min(1, 1.12 - d * 0.014)).toFixed(3)})`;
    });
  }
  free() { for (const e of this.els) e.remove(); this.els = []; }
}
