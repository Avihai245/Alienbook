"use client";
// Fifteen seconds of the game as an upright film, the shape phones and social networks use. It is made on your own device from
// what is on the screen, with the sound you hear. Nothing is sent anywhere before you post it.
import { brand } from "@/features/share/story";
import { filmMime } from "@/features/creative/name-film";

export const CLIP = { w: 720, h: 1280, secs: 15 };
export const canFilm = () => !!filmMime();
export class Film {
  private cv = document.createElement("canvas"); private c: CanvasRenderingContext2D; private rec: MediaRecorder; private film: MediaStream; private parts: Blob[] = []; private t0 = performance.now(); private last = -99; private over = false; private done: Promise<void>; private mime: string; private k: number;
  constructor(private from: HTMLCanvasElement, audio: MediaStream | null, private place: () => string, low: boolean) {
    const type = filmMime(); if (!type) throw new Error("unsupported"); this.mime = type.split(";")[0]; this.k = low ? 0.75 : 1; this.cv.width = CLIP.w * this.k; this.cv.height = CLIP.h * this.k; this.c = this.cv.getContext("2d", { alpha: false })!; this.c.imageSmoothingQuality = "high"; this.c.fillRect(0, 0, this.cv.width, this.cv.height);
    this.film = this.cv.captureStream(30); audio?.getAudioTracks().forEach((t) => this.film.addTrack(t)); this.rec = new MediaRecorder(this.film, { mimeType: type, videoBitsPerSecond: low ? 4_000_000 : 7_000_000 }); this.rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); }; this.done = new Promise((r) => { this.rec.onstop = () => r(); }); this.rec.start(500);
  }
  get secs() { return (performance.now() - this.t0) / 1000; }
  /** Call right after a frame was drawn, in the same turn, while the picture is still there. */
  frame() {
    if (this.over) return; const t = this.secs; if (t - this.last < 1 / 32) return; this.last = t; const { c, from, cv } = this, W = cv.width, H = cv.height, s = Math.max(W / from.width, H / from.height), w = W / s, h = H / s; c.drawImage(from, (from.width - w) / 2, (from.height - h) / 2, w, h, 0, 0, W, H);
    c.save(); c.scale(this.k, this.k); const g = c.createLinearGradient(0, CLIP.h - 260, 0, CLIP.h); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.6)"); c.fillStyle = g; c.fillRect(0, CLIP.h - 260, CLIP.w, 260); brand(c, 40, CLIP.h - 190, 1.15); c.font = "800 34px Figtree, sans-serif"; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = "#fff"; c.fillText(this.place(), 46, CLIP.h - 86, CLIP.w - 92); c.font = "600 26px Figtree, sans-serif"; c.fillStyle = "rgba(255,255,255,.85)"; c.fillText("Every World, free at alienbook.io", 46, CLIP.h - 46, CLIP.w - 92); c.restore();
  }
  async stop(): Promise<File | null> {
    if (this.over) return null; this.over = true; const secs = this.secs; if (this.rec.state !== "inactive") this.rec.stop(); await this.done; this.film.getVideoTracks().forEach((t) => t.stop()); if (secs < 2 || !this.parts.length) return null;
    return new File([new Blob(this.parts, { type: this.mime })], `every-world.${this.mime === "video/mp4" ? "mp4" : "webm"}`, { type: this.mime });
  }
}
