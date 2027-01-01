"use client";
// Films a round while it is played: the game itself at full quality, the score, the sounds, and the result at the end.
// It is made on the player's own device and stays there until they post or send it.
import { filmMime } from "@/features/creative/name-film";
import { formatScore, type GameEntry } from "@/features/extras/games/catalog";
import { coverSrc } from "@/features/extras/games/howto";
import { brand, text } from "@/features/share/story";
import { turn } from "./segments";
import type { Paint } from "./scenes";

// Everything that matters stays clear of the edges: a tall phone crops the sides of a reel, and its caption covers the bottom.
const W = 720, H = 1280, X = 60, GAME = { x: X, y: 302, s: 600 }, END = 2.6, LIME = "#d3f82b";
const SHARP = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/webm;codecs=vp9,opus"];   // the first kinds that may be 1080 wide
type Part = { rec: MediaRecorder; parts: Blob[]; at: number };
export type Made = { film: File | null; picture: Blob | null };

export class Replay {
  private cv = document.createElement("canvas"); private c: CanvasRenderingContext2D; private base = document.createElement("canvas"); private field: HTMLCanvasElement | null = null;
  private k: number; private mime: string | undefined; private film: MediaStream | null = null; private runs: Part[] = []; private raf = 0; private t = 0; private last = 0; private drawn = -1; private slow = 0; private two = true;
  private score = 0; private final: { score: number; line: string; at: number } | null = null; private finish: ((m: Made) => void) | null = null; private over = false;

  constructor(private game: GameEntry, private from: () => HTMLCanvasElement | null, private paint: () => Paint | null, private audio: () => MediaStream | null, private target?: number) {
    const can = typeof MediaRecorder !== "undefined" && !!filmMime(), sharp = can && (navigator.hardwareConcurrency ?? 2) >= 6 ? SHARP.find((m) => MediaRecorder.isTypeSupported(m)) : undefined;
    this.mime = sharp ?? (can ? filmMime() : undefined); this.k = sharp ? 1.5 : 1;
    for (const x of [this.cv, this.base]) { x.width = W * this.k; x.height = H * this.k; }
    this.c = this.cv.getContext("2d", { alpha: false })!;
    this.ground(null);
    void Promise.all(["500 90px Saira", "700 40px Figtree", "800 60px Figtree"].map((f) => document.fonts.load(f))).catch(() => undefined).then(() => this.ground(null));
    const art = new Image(); art.onload = () => this.ground(art); art.src = coverSrc(game.key);
    document.addEventListener("visibilitychange", this.seen);
    this.last = performance.now(); this.open(); this.raf = requestAnimationFrame(this.loop);
  }

  setScore(n: number) { this.score = n; }

  /** The round is over: the result is added to the film. Resolves when the film is ready. */
  end(score: number, line: string): Promise<Made> {
    if (this.over) return Promise.resolve({ film: null, picture: null });
    this.score = score; this.final = { score, line, at: this.t };
    return new Promise((ok) => { this.finish = ok; });
  }
  cancel() { if (this.over) return; this.close(); this.runs.forEach((r) => stop(r.rec)); this.runs = []; this.finish?.({ film: null, picture: null }); }

  private close() { this.over = true; cancelAnimationFrame(this.raf); document.removeEventListener("visibilitychange", this.seen); }
  private seen = () => { for (const r of this.runs) try { if (document.hidden) r.rec.pause(); else r.rec.resume(); } catch { /* it had stopped */ } this.last = performance.now(); };

  private open(): boolean {
    if (!this.mime) return false;
    try {
      if (!this.film) { this.film = this.cv.captureStream(30); this.audio()?.getAudioTracks().forEach((t) => this.film!.addTrack(t)); }
      const rec = new MediaRecorder(this.film, { mimeType: this.mime, videoBitsPerSecond: this.k > 1 ? 7_000_000 : 4_500_000 }), run: Part = { rec, parts: [], at: this.t };
      rec.ondataavailable = (e) => { if (e.data.size) run.parts.push(e.data); };
      rec.start(1000); this.runs.push(run); return true;
    } catch { return false; }
  }

  private loop = (now: number) => {
    if (this.over) return; this.raf = requestAnimationFrame(this.loop);
    const gap = now - this.last; this.last = now; if (document.hidden) return;
    this.t += Math.min(0.25, Math.max(0, gap / 1000));
    // A device that cannot keep up gets its game back: no film, only the picture at the end.
    if (!this.final && this.runs.length) { this.slow = this.slow * 0.98 + gap * 0.02; if (this.slow > 55) { this.runs.forEach((r) => stop(r.rec)); this.runs = []; this.mime = undefined; } }
    if (this.t - this.drawn < 1 / 31) return;
    this.drawn = this.t; this.frame();
    if (this.final) { if (this.t - this.final.at >= (this.runs.length ? END : 0.8)) void this.done(); return; }
    const todo = turn(this.runs.map((r) => this.t - r.at));
    if (todo === "open" && this.two) this.two = this.open();
    else if (todo === "drop") stop(this.runs.shift()!.rec);
    else if (!this.two && this.runs[0] && this.t - this.runs[0].at > 75) { stop(this.runs.shift()!.rec); this.open(); }   // one recorder at a time here
  };

  private async done() {
    this.close(); const run = this.runs.shift(); this.runs.forEach((r) => stop(r.rec)); this.runs = [];
    const picture = await new Promise<Blob | null>((ok) => { try { this.cv.toBlob(ok, "image/jpeg", 0.92); } catch { ok(null); } });
    let film: File | null = null;
    if (run && this.mime) {
      await new Promise<void>((ok) => { run.rec.onstop = () => ok(); if (run.rec.state === "inactive") ok(); else run.rec.stop(); });
      const type = this.mime.split(";")[0], blob = new Blob(run.parts, { type });
      if (blob.size > 2000) film = new File([blob], `alienbook-${this.game.key.replace(/_/g, "-")}.${type === "video/mp4" ? "mp4" : "webm"}`, { type });
    }
    this.film?.getVideoTracks().forEach((t) => t.stop()); this.finish?.({ film, picture });
  }

  /** What never changes: drawn once, and copied from there. */
  private ground(art: HTMLImageElement | null) {
    const c = this.base.getContext("2d", { alpha: false })!; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.fillStyle = "#07070c"; c.fillRect(0, 0, W, H);
    art ??= this.art; this.art = art;
    if (art) { const s = document.createElement("canvas"); s.width = s.height = 12; s.getContext("2d")!.drawImage(art, 0, 0, 12, 12); c.imageSmoothingQuality = "high"; c.drawImage(s, 2, 1, 7, 10, 0, 0, W, H); }   // tiny and back up: a soft blur in every browser
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(7,7,12,.72)"); g.addColorStop(0.5, "rgba(7,7,12,.5)"); g.addColorStop(1, "rgba(7,7,12,.92)"); c.fillStyle = g; c.fillRect(0, 0, W, H);
    brand(c, X - 4, 84, 0.95);
    let size = 62; c.font = `500 ${size}px Saira, Figtree, sans-serif`; size = Math.min(size, (size * (W - X * 2)) / c.measureText(this.game.name).width); text(c, this.game.name, X, 212, W, size, { display: true });
    this.still(); this.frame();
  }
  private art: HTMLImageElement | null = null;
  private still() { this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.drawImage(this.base, 0, 0); }

  private source(): HTMLCanvasElement | null {
    const cv = this.from(); if (cv) return cv;
    const p = this.paint(); if (!p) return null;
    if (!this.field) { this.field = document.createElement("canvas"); this.field.width = this.field.height = 480 * (this.k > 1 ? 2.25 : 1.5); }
    const c = this.field.getContext("2d")!; c.setTransform(this.field.width / 480, 0, 0, this.field.width / 480, 0, 0); p(c); return this.field;
  }
  private frame() {
    const { c, k } = this, { x, y, s } = GAME;
    c.setTransform(1, 0, 0, 1, 0, 0); const top = 222 * k, h = 78 * k; c.drawImage(this.base, 0, top, W * k, h, 0, top, W * k, h);
    c.setTransform(k, 0, 0, k, 0, 0);
    text(c, formatScore(this.game, this.score), X, 276, W, 50, { weight: 800, color: LIME });
    if (this.target != null) text(c, `To beat: ${formatScore(this.game, this.target)}`, W - X, 274, W, 27, { weight: 700, align: "right" });
    c.save(); c.beginPath(); c.roundRect(x, y, s, s, 36); c.clip(); c.fillStyle = "#000"; c.fillRect(x, y, s, s);
    const from = this.source(); if (from?.width) { c.imageSmoothingQuality = "high"; c.drawImage(from, x, y, s, s); }
    if (this.final) {
      const u = Math.min(1, (this.t - this.final.at) / 0.55), e = 1 - Math.pow(1 - u, 3), cx = W / 2, cy = y + s / 2, n = formatScore(this.game, this.final.score);
      c.globalAlpha = 0.88 * e; c.fillStyle = "#07070c"; c.fillRect(x, y, s, s); c.globalAlpha = e;
      text(c, this.final.line, cx, cy - 84, s, 38, { weight: 800, align: "center" });
      c.translate(cx, cy + 36); c.scale(0.7 + 0.3 * e, 0.7 + 0.3 * e); let z = 120; c.font = `800 ${z}px Figtree, sans-serif`; z = Math.min(z, (z * (s - 60)) / c.measureText(n).width); text(c, n, 0, 0, W * 2, z, { weight: 800, color: LIME, align: "center" });
      c.setTransform(k, 0, 0, k, 0, 0); text(c, "Can you beat me?", cx, cy + 128, s, 36, { weight: 800, align: "center" }); text(c, "Play free at alienbook.io", cx, cy + 170, s, 26, { weight: 700, align: "center" });
    }
    c.restore(); c.globalAlpha = 1;
  }
}
const stop = (r: MediaRecorder) => { r.ondataavailable = null; try { if (r.state !== "inactive") r.stop(); } catch { /* already */ } };
