"use client";
// Beam Studio engine — TypeScript port of the design's ab-reelstudio.js + ab-templates.js.
// Live 540×960 canvas compositing (filters, FX, text, captions, synthesized music, animated scene
// templates) and burn-in export to WebM through captureStream + MediaRecorder. Fully on-device.
import { CL, FAM, ROWS } from "./templates-data";

export const W = 540, H = 960;

export type PresetKey = "none" | "pleiadian" | "sirian" | "lyran" | "reptilian" | "aurora" | "solar" | "dream" | "void";
export const PRESETS: Record<PresetKey, { name: string; f: (k: number) => string; tint: string | null }> = {
  none: { name: "Original", f: () => "", tint: null },
  pleiadian: { name: "Pleiadian", f: (k) => `saturate(${1 + 0.35 * k}) hue-rotate(${-18 * k}deg) brightness(${1 + 0.08 * k}) contrast(${1 + 0.06 * k})`, tint: "#7ec8e3" },
  sirian: { name: "Sirian", f: (k) => `hue-rotate(${14 * k}deg) saturate(${1 + 0.3 * k}) contrast(${1 + 0.15 * k})`, tint: "#3a5bff" },
  lyran: { name: "Lyran", f: (k) => `sepia(${0.4 * k}) saturate(${1 + 0.5 * k}) brightness(${1 + 0.07 * k})`, tint: "#ffb14a" },
  reptilian: { name: "Reptilian", f: (k) => `hue-rotate(${55 * k}deg) saturate(${1 + 0.6 * k}) contrast(${1 + 0.25 * k})`, tint: "#3fd07d" },
  aurora: { name: "Aurora", f: (k) => `hue-rotate(${110 * k}deg) saturate(${1 + 0.8 * k}) brightness(${1 + 0.05 * k})`, tint: "#b58cff" },
  solar: { name: "Solar", f: (k) => `sepia(${0.55 * k}) saturate(${1 + 0.6 * k}) brightness(${1 + 0.1 * k})`, tint: "#ffd24a" },
  dream: { name: "Dream", f: (k) => `blur(${1.2 * k}px) brightness(${1 + 0.1 * k}) saturate(${1 + 0.2 * k})`, tint: "#ff9ad5" },
  void: { name: "Void", f: (k) => `grayscale(${k}) contrast(${1 + 0.3 * k}) brightness(${1 - 0.15 * k})`, tint: null },
};

export const TRACKS = [
  { id: "none", name: "No music", note: "" }, { id: "drift", name: "Ambient Drift", note: "Slow pads" }, { id: "heart", name: "528 Hz Heart", note: "Solfeggio tone" },
  { id: "space", name: "Deep Space", note: "Low drone" }, { id: "pulse", name: "Uplift Pulse", note: "Rising arpeggio" }, { id: "bells", name: "Dream Bells", note: "Pentatonic bells" },
] as const;

export type TextLayer = { id: string; text: string; x: number; y: number; size: number; color: string; style: "outline" | "plain" | "box" | "neon" };
export type Caption = { s: number; e: number; text: string };
export type FxKey = "vignette" | "grain" | "glow" | "scan" | "flash";
export type Params = {
  filter: PresetKey; k: number; adj: { b: number; c: number; s: number }; fx: Record<FxKey, boolean>;
  texts: TextLayer[]; caps: Caption[]; capStyle: "pop" | "classic" | "neon"; trim: [number, number]; speed: number;
  music: string; mv: number; ov: number; sceneTexts: string[]; sceneColor: string;
};
export type Scene = { name: string; desc: string; dur: number; color: string; slots: [string, string][]; family?: string; theme?: number; cat?: string; tags?: string[] };

const THEMES: [string, string][] = [["#04060b", "#0b0f19"], ["#041a1c", "#0b0f2a"], ["#150a2a", "#2a0b3a"], ["#2a1208", "#3a1020"], ["#031a2c", "#04101c"], ["#2a0a08", "#14060a"], ["#041a0e", "#06120a"], ["#0a0a0a", "#1c1c1c"]];
const FT: Record<string, number> = { lineage: 7, frequency: 4.5, countdown: 7, intention: 6.5, cosmic: 3, beforeafter: 1.2, quote: 5.5, thisorthat: 5, checklist: 6.5, routine: 6, announce: 4.5, gauge: 5, meme: 2.5, affirm: 3.5 };

export const SCENES: Record<string, Scene> = {
  lineage: { name: "Which lineage are you?", desc: "A spinning wheel reveals your star family.", dur: 9, color: "#7ec8e3", slots: [["Title", "Which lineage are you?"], ["Result", "Pleiadian"], ["Subtitle", "Light carriers"]] },
  frequency: { name: "My frequency today", desc: "A counter climbs to your number with pulsing rings.", dur: 7, color: "#d3f82b", slots: [["Title", "My frequency today"], ["Number and unit", "528 Hz"], ["Closing line", "Raise yours on Alienbook"]] },
  countdown: { name: "3 ways I raise my frequency", desc: "Three practices appear one by one.", dur: 9, color: "#3fd07d", slots: [["Title", "3 ways I raise my frequency"], ["First", "Slow breath at sunrise"], ["Second", "Walk with no phone"], ["Third", "Say thank you out loud"]] },
  intention: { name: "Intention drop", desc: "Your sentence types out over a moving aurora.", dur: 8, color: "#b58cff", slots: [["Intention", "Today I choose peace over proving."], ["Signature", "{handle}"]] },
  cosmic: { name: "Cosmic fact", desc: "Fly through stars into a fact worth sharing.", dur: 8, color: "#ffb14a", slots: [["Label", "Did you know"], ["Fact", "The light from Sirius left it 8.6 years ago."]] },
  beforeafter: { name: "Before and after", desc: "A split wipe between two versions of you.", dur: 8, color: "#ff6bd6", slots: [["Before", "Before"], ["After", "After"], ["Caption", "Same me, new frequency"]] },
};

// ab-templates.js: register every catalogue row as a scene of its family.
export const CATALOG: string[] = (() => {
  const base: Record<string, [string, string]> = { lineage: ["Lineage", "lineage"], frequency: ["Spiritual", "sound,meditation"], countdown: ["Healing", "breathwork,healing"], intention: ["Spiritual", "meditation"], cosmic: ["Science", "science,astrology"], beforeafter: ["Lifestyle", "healing"] };
  Object.keys(base).forEach((id) => { const S = SCENES[id]; S.cat = base[id][0]; S.tags = base[id][1].split(","); S.family = id; S.theme = 0; });
  const ids = [...Object.keys(base)];
  let n = 1;
  Object.keys(ROWS).forEach((fam) => ROWS[fam].forEach((r) => {
    const [name, cat, col, th, tags, ...slots] = r;
    const F = FAM[fam];
    const id = "t" + String(n++).padStart(3, "0");
    SCENES[id] = { name, desc: F.desc, dur: F.dur, color: CL[col], family: fam, theme: th, cat, tags: tags.split(","), slots: F.labels.map((l, i) => [l, slots[i] == null ? "" : slots[i]] as [string, string]) };
    ids.push(id);
  }));
  return ids;
})();
export const CATS: string[] = [...new Set(CATALOG.map((id) => SCENES[id].cat as string))];

type Ctx = CanvasRenderingContext2D;
function wrap(x: Ctx, text: string, maxW: number) {
  const words = String(text).split(/\s+/), lines: string[] = []; let cur = "";
  words.forEach((w) => { const t = cur ? cur + " " + w : w; if (x.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
}

function synth(ctx: AudioContext, out: AudioNode, id: string) {
  const nodes: AudioNode[] = [], timers: ReturnType<typeof setInterval>[] = [];
  const g = ctx.createGain(); g.gain.value = 0; g.connect(out); g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2); nodes.push(g);
  const osc = (type: OscillatorType, f: number, v: number, dest?: AudioNode) => { const o = ctx.createOscillator(), gg = ctx.createGain(); o.type = type; o.frequency.value = f; gg.gain.value = v; o.connect(gg); gg.connect(dest || g); o.start(); nodes.push(o, gg); return o; };
  const note = (f: number, d: number, v: number, type?: OscillatorType) => { const o = ctx.createOscillator(), gg = ctx.createGain(); o.type = type || "sine"; o.frequency.value = f; const t = ctx.currentTime; gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.02); gg.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(gg); gg.connect(g); o.start(t); o.stop(t + d + 0.05); };
  if (id === "drift") {
    [220, 261.63, 329.63, 440].forEach((f, i) => {
      const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 700; fl.connect(g); nodes.push(fl);
      const o = osc("sawtooth", f, 0.05, fl);
      const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 0.08 + i * 0.03; lg.gain.value = 3; l.connect(lg); lg.connect(o.frequency); l.start(); nodes.push(l, lg);
    });
  } else if (id === "heart") {
    osc("sine", 528, 0.22); osc("sine", 264, 0.12); osc("sine", 792, 0.05);
    const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 0.2; lg.gain.value = 0.08; l.connect(lg); lg.connect(g.gain); l.start(); nodes.push(l, lg);
  } else if (id === "space") {
    osc("sine", 55, 0.35); osc("triangle", 82.4, 0.14);
    const n = ctx.createBufferSource(), b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.5;
    n.buffer = b; n.loop = true; const fl = ctx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 320; const ng = ctx.createGain(); ng.gain.value = 0.12; n.connect(fl); fl.connect(ng); ng.connect(g); n.start(); nodes.push(n, fl, ng);
  } else if (id === "pulse") {
    const sc = [261.63, 329.63, 392, 523.25, 392, 329.63, 440, 523.25]; let i = 0;
    const tick = () => { note(sc[i % sc.length] * (i % 16 > 7 ? 1.5 : 1), 0.35, 0.18, "triangle"); if (i % 4 === 0) note(65.4, 0.5, 0.25, "sine"); i++; };
    tick(); timers.push(setInterval(tick, 260));
  } else if (id === "bells") {
    const P = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const tick = () => { note(P[Math.floor(Math.random() * P.length)], 2.2, 0.14, "sine"); if (Math.random() < 0.4) note(P[Math.floor(Math.random() * P.length)] / 2, 2.8, 0.1, "sine"); };
    tick(); timers.push(setInterval(tick, 700));
  }
  return () => {
    timers.forEach(clearInterval);
    try { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.25); } catch { /* closed */ }
    setTimeout(() => nodes.forEach((n) => { try { (n as AudioScheduledSourceNode).stop?.(); n.disconnect(); } catch { /* already stopped */ } }), 400);
  };
}

export function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
}

export class ReelEngine {
  cv: HTMLCanvasElement; x: Ctx; v: HTMLVideoElement; p: Params;
  dur = 0; useScene = false; sceneT = 0; scenePlaying = false; sceneId: string | null = null;
  onTick: ((t: number, playing: boolean) => void) | null = null;
  exporting = false; running = true; private last = 0; private lastNow = 0; private noise: HTMLCanvasElement | null = null; private ng = -1;
  ac?: AudioContext; dest?: MediaStreamAudioDestinationNode; gOrig?: GainNode; gMusic?: GainNode; private src?: MediaElementAudioSourceNode;
  private custom?: AudioBuffer; private stopFn: (() => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.cv = canvas; canvas.width = W; canvas.height = H;
    this.x = canvas.getContext("2d") as Ctx;
    this.v = document.createElement("video"); this.v.playsInline = true; this.v.crossOrigin = "anonymous"; this.v.loop = false;
    this.p = ReelEngine.defaults();
    this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
    this.v.addEventListener("ended", () => { if (!this.exporting) { this.v.currentTime = this.p.trim[0]; this.stopMusic(); } });
  }
  static defaults(): Params {
    return { filter: "none", k: 0.8, adj: { b: 1, c: 1, s: 1 }, fx: { vignette: false, grain: false, glow: false, scan: false, flash: false }, texts: [], caps: [], capStyle: "pop", trim: [0, 1], speed: 1, music: "none", mv: 0.6, ov: 1, sceneTexts: [], sceneColor: "#d3f82b" };
  }
  set(p: Partial<Params>) { this.p = { ...this.p, ...p }; this.v.playbackRate = this.p.speed || 1; if (this.gOrig) this.gOrig.gain.value = this.p.ov; if (this.gMusic) this.gMusic.gain.value = this.p.mv; }
  async load(src: string) {
    this.useScene = false; this.sceneId = null; const v = this.v; v.srcObject = null; v.src = src; v.muted = false;
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = rej; });
    // MediaRecorder WebM files report Infinity until fully scanned; seek far to force a real duration.
    if (!isFinite(v.duration)) { await new Promise<void>((res) => { const done = () => { v.removeEventListener("durationchange", done); res(); }; v.addEventListener("durationchange", done); v.currentTime = 1e6; setTimeout(done, 1500); }); }
    this.dur = v.duration && isFinite(v.duration) ? v.duration : 15; this.p.trim = [0, this.dur]; v.currentTime = 0; return this.dur;
  }
  audio() {
    if (this.ac) return;
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ac = new A(); this.dest = this.ac.createMediaStreamDestination(); this.gOrig = this.ac.createGain(); this.gMusic = this.ac.createGain();
    try { this.src = this.ac.createMediaElementSource(this.v); this.src.connect(this.gOrig); } catch { /* element already wired */ }
    this.gOrig.connect(this.ac.destination); this.gOrig.connect(this.dest); this.gMusic.connect(this.ac.destination); this.gMusic.connect(this.dest);
    this.gOrig.gain.value = this.p.ov; this.gMusic.gain.value = this.p.mv;
  }
  async setMusicFile(file: File) { this.audio(); this.custom = await this.ac!.decodeAudioData(await file.arrayBuffer()); }
  startMusic() {
    this.audio(); this.stopMusic(); const ac = this.ac!; if (ac.state === "suspended") void ac.resume();
    const id = this.p.music;
    if (id === "custom" && this.custom) { const s = ac.createBufferSource(); s.buffer = this.custom; s.loop = true; s.connect(this.gMusic!); s.start(); this.stopFn = () => { try { s.stop(); } catch { /* stopped */ } }; }
    else if (id && id !== "none") this.stopFn = synth(ac, this.gMusic!, id);
  }
  stopMusic() { if (this.stopFn) { this.stopFn(); this.stopFn = null; } }
  play() {
    this.audio(); if (this.ac!.state === "suspended") void this.ac!.resume(); const v = this.v;
    if (this.useScene) { if (this.sceneT >= this.p.trim[1] - 0.05 || this.sceneT < this.p.trim[0]) this.sceneT = this.p.trim[0]; this.scenePlaying = true; this.startMusic(); return; }
    if (v.currentTime >= this.p.trim[1] - 0.05 || v.currentTime < this.p.trim[0]) v.currentTime = this.p.trim[0];
    v.playbackRate = this.p.speed || 1; void v.play().catch(() => undefined); this.startMusic();
  }
  pause() { this.v.pause(); this.scenePlaying = false; this.stopMusic(); }
  seek(t: number) { const c = Math.max(0, Math.min(this.dur || 0, t)); if (this.useScene) { this.sceneT = c; return; } this.v.currentTime = c; }
  get time() { return this.useScene ? this.sceneT : this.v.currentTime; }
  get playing() { return this.useScene ? this.scenePlaying : !this.v.paused && !this.v.ended; }
  private loop(now: number) {
    if (!this.running) return; requestAnimationFrame(this.loop);
    const dt = Math.max(0, Math.min(0.1, (now - (this.lastNow || now)) / 1000)); this.lastNow = now;
    if (this.useScene) { if (this.scenePlaying) { this.sceneT += dt * (this.p.speed || 1); if (this.sceneT >= this.p.trim[1] && !this.exporting) { this.pause(); this.sceneT = this.p.trim[0]; } } }
    else if (!this.exporting && this.playing && this.v.currentTime >= this.p.trim[1]) { this.pause(); this.v.currentTime = this.p.trim[0]; }
    const t = this.time; this.draw(t, now);
    if (this.onTick && now - this.last > 90) { this.last = now; this.onTick(t, this.playing); }
  }
  private drawVideo(x: Ctx) { const v = this.v; if (!v.videoWidth) return; const s = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * s, h = v.videoHeight * s; x.drawImage(v, (W - w) / 2, (H - h) / 2, w, h); }
  draw(t: number, now: number) {
    const x = this.x, p = this.p; x.save(); x.fillStyle = "#000"; x.fillRect(0, 0, W, H);
    const pr = PRESETS[p.filter] || PRESETS.none; const adj = `brightness(${p.adj.b}) contrast(${p.adj.c}) saturate(${p.adj.s})`;
    x.filter = (pr.f(p.k) + " " + adj).trim();
    if (this.useScene) this.drawScene(t); else this.drawVideo(x);
    x.filter = "none";
    if (pr.tint && p.k > 0) {
      x.globalCompositeOperation = "soft-light"; x.globalAlpha = 0.55 * p.k; x.fillStyle = pr.tint; x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = "screen"; x.globalAlpha = 0.14 * p.k; const g = x.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, H * 0.7); g.addColorStop(0, pr.tint); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
    }
    if (p.fx.glow) { x.globalCompositeOperation = "screen"; x.globalAlpha = 0.22; x.filter = "blur(18px) brightness(1.3)"; this.drawVideo(x); x.filter = "none"; x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; }
    if (p.fx.vignette) { const g = x.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.72); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,.65)"); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    if (p.fx.scan) { x.fillStyle = "rgba(0,0,0,.18)"; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1.5); }
    if (p.fx.grain) {
      if (!this.noise) { const c = document.createElement("canvas"); c.width = c.height = 180; this.noise = c; }
      if (((now / 60) | 0) !== this.ng) { this.ng = (now / 60) | 0; const nc = this.noise.getContext("2d")!, id = nc.createImageData(180, 180); for (let i = 0; i < id.data.length; i += 4) { const n = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = n; id.data[i + 3] = 34; } nc.putImageData(id, 0, 0); }
      const pat = x.createPattern(this.noise, "repeat"); if (pat) { x.fillStyle = pat; x.fillRect(0, 0, W, H); }
    }
    if (p.fx.flash) { const ph = (t * 0.8) % 1; if (ph < 0.08) { x.fillStyle = "rgba(255,255,255," + 0.35 * (1 - ph / 0.08) + ")"; x.fillRect(0, 0, W, H); } }
    p.texts.forEach((tl) => this.text(tl)); this.captions(t); x.restore();
  }
  private text(tl: TextLayer) {
    const x = this.x; if (!tl.text) return; x.save();
    x.font = `${tl.style === "plain" ? 700 : 800} ${tl.size}px Figtree, system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
    const lines = wrap(x, tl.text, W * 0.82), lh = tl.size * 1.2, cx = tl.x * W, cy = tl.y * H, top = cy - (lines.length * lh) / 2;
    if (tl.style === "box") { const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 28, h = lines.length * lh + 18; x.fillStyle = tl.color; x.beginPath(); if (x.roundRect) x.roundRect(cx - w / 2, cy - h / 2, w, h, 12); else x.rect(cx - w / 2, cy - h / 2, w, h); x.fill(); }
    lines.forEach((l, i) => {
      const y = top + lh * (i + 0.5);
      if (tl.style === "outline") { x.lineWidth = tl.size * 0.16; x.strokeStyle = "#000"; x.lineJoin = "round"; x.strokeText(l, cx, y); x.fillStyle = tl.color; }
      else if (tl.style === "neon") { x.shadowColor = tl.color; x.shadowBlur = 22; x.fillStyle = "#fff"; x.fillText(l, cx, y); x.shadowBlur = 40; x.fillStyle = tl.color; }
      else if (tl.style === "box") x.fillStyle = tl.color === "#ffffff" || tl.color === "#d3f82b" ? "#000" : "#fff";
      else { x.shadowColor = "rgba(0,0,0,.7)"; x.shadowBlur = 12; x.fillStyle = tl.color; }
      x.fillText(l, cx, y);
    });
    x.restore();
  }
  private captions(t: number) {
    const c = this.p.caps.find((q) => t >= q.s && t <= q.e); if (!c || !c.text) return;
    const x = this.x, st = this.p.capStyle; x.save(); x.textAlign = "center"; x.textBaseline = "middle";
    const size = st === "pop" ? 44 : 38; x.font = `800 ${size}px Figtree, system-ui, sans-serif`;
    const lines = wrap(x, c.text, W * 0.8), lh = size * 1.22, cy = H * 0.74, top = cy - (lines.length * lh) / 2;
    const age = Math.min(1, (t - c.s) / 0.18); const sc = st === "pop" ? 0.85 + 0.15 * (1 - Math.pow(1 - age, 3)) : 1;
    x.translate(W / 2, cy); x.scale(sc, sc); x.translate(-W / 2, -cy);
    if (st === "classic") { const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 30, h = lines.length * lh + 16; x.fillStyle = "rgba(0,0,0,.65)"; x.fillRect(W / 2 - w / 2, cy - h / 2, w, h); }
    lines.forEach((l, i) => {
      const y = top + lh * (i + 0.5);
      if (st === "pop") { x.lineWidth = 9; x.strokeStyle = "#000"; x.lineJoin = "round"; x.strokeText(l, W / 2, y); x.fillStyle = "#ffe53b"; }
      else if (st === "neon") { x.shadowColor = "#d3f82b"; x.shadowBlur = 24; x.fillStyle = "#d3f82b"; } else x.fillStyle = "#fff";
      x.fillText(l, W / 2, y);
    });
    x.restore();
  }
  private async record(onProgress: ((p: number) => void) | undefined, start: () => void, progress: () => number, finished: () => boolean): Promise<Blob> {
    const mime = pickRecorderMime();
    if (!mime || typeof this.cv.captureStream !== "function") throw new Error("recording_unsupported");
    const vs = this.cv.captureStream(30); this.dest!.stream.getAudioTracks().forEach((tk) => vs.addTrack(tk));
    const rec = new MediaRecorder(vs, { mimeType: mime, videoBitsPerSecond: 4e6 }); const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise<Blob>((res) => (rec.onstop = () => res(new Blob(chunks, { type: mime.split(";")[0] }))));
    rec.start(250); start();
    await new Promise<void>((res) => { const iv = setInterval(() => { onProgress?.(Math.min(1, Math.max(0, progress()))); if (finished()) { clearInterval(iv); res(); } }, 120); });
    this.pause(); await new Promise((r) => setTimeout(r, 150)); rec.stop(); vs.getTracks().forEach((tk) => { if (tk.kind === "video") tk.stop(); });
    return done;
  }
  async export(onProgress?: (p: number) => void): Promise<Blob> {
    this.audio(); const [a, b] = this.p.trim; this.pause(); this.exporting = true;
    try {
      if (this.useScene) {
        this.sceneT = a; this.lastNow = performance.now();
        return await this.record(onProgress, () => { void this.ac!.resume(); this.scenePlaying = true; this.startMusic(); }, () => (this.sceneT - a) / Math.max(0.1, b - a), () => this.sceneT >= b - 0.04);
      }
      const v = this.v; v.currentTime = a; await new Promise((r) => setTimeout(r, 200));
      return await this.record(onProgress, () => { v.playbackRate = this.p.speed || 1; void this.ac!.resume(); void v.play().catch(() => undefined); this.startMusic(); },
        () => (v.currentTime - a) / Math.max(0.1, b - a), () => v.currentTime >= b - 0.04 || v.ended);
    } finally {
      this.exporting = false; if (this.useScene) this.sceneT = a; else this.v.currentTime = a;
    }
  }
  loadScene(id: string, texts?: string[], color?: string) {
    const S = SCENES[id]; this.pause(); this.v.removeAttribute("src"); this.v.srcObject = null; this.useScene = true; this.sceneId = id; this.dur = S.dur; this.sceneT = 0; this.p.trim = [0, S.dur];
    this.p.sceneTexts = texts || S.slots.map((s) => s[1]); this.p.sceneColor = color || S.color; return S.dur;
  }
  /** Representative still of the current frame (cover image / poster). */
  snapshot(type = "image/jpeg", q = 0.86): Promise<Blob | null> { return new Promise((res) => this.cv.toBlob((b) => res(b), type, q)); }
  destroy() { this.running = false; this.pause(); try { this.v.removeAttribute("src"); this.v.load(); void this.ac?.close(); } catch { /* closing */ } }

  private drawScene(t: number) {
    const x = this.x, p = this.p, S = SCENES[this.sceneId || ""]; if (!S) return;
    const tx = p.sceneTexts || [], c = p.sceneColor || S.color;
    const rgba = (al: number) => { const n = parseInt(c.replace("#", ""), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + al + ")"; };
    const g = x.createLinearGradient(0, 0, 0, H); const TH = THEMES[S.theme || 0] || THEMES[0]; g.addColorStop(0, TH[0]); g.addColorStop(1, TH[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const rn = (i: number) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
    const glow = x.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, H * 0.6); glow.addColorStop(0, rgba(0.28)); glow.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = glow; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { x.fillStyle = "rgba(255,255,255," + (0.15 + 0.5 * Math.abs(Math.sin(t * (0.5 + rn(i + 9)) + i))) + ")"; x.beginPath(); x.arc(rn(i) * W, ((rn(i + 40) * H - t * 12 * (0.3 + rn(i + 3))) % H + H) % H, 1 + 1.6 * rn(i + 77), 0, 6.283); x.fill(); }
    const ease = (k: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
    const T = (s: string, px: number, py: number, size: number, col?: string, wgt?: number, al?: CanvasTextAlign, maxW?: number) => { x.save(); x.textAlign = al || "center"; x.textBaseline = "middle"; x.font = (wgt || 800) + " " + size + "px Figtree, system-ui, sans-serif"; const lines = wrap(x, s, maxW || W * 0.82), lh = size * 1.18; lines.forEach((l, i) => { const yy = py + (i - (lines.length - 1) / 2) * lh; x.shadowColor = "rgba(0,0,0,.6)"; x.shadowBlur = 14; x.fillStyle = col || "#fff"; x.fillText(l, px, yy); }); x.restore(); };
    const mono = (s: string, px: number, py: number, size: number, col?: string) => { x.save(); x.textAlign = "center"; x.textBaseline = "middle"; x.font = "600 " + size + "px ui-monospace, 'IBM Plex Mono', monospace"; x.fillStyle = col || c; x.fillText(s, px, py); x.restore(); };
    const RR = (px: number, py: number, w: number, h: number, r: number) => { x.beginPath(); if (x.roundRect) x.roundRect(px, py, w, h, r); else x.rect(px, py, w, h); };
    const id = S.family || this.sceneId;
    if (id === "lineage") {
      const names = ["Pleiadian", "Sirian", "Arcturian", "Lyran", "Orion", "Andromedan", "Reptilian", "Hybrid"]; const cols = ["#7ec8e3", "#26c6da", "#8c9eff", "#ffd24a", "#ff8a65", "#b58cff", "#3fd07d", "#ff6bd6"];
      if (t < 2.4) { const k = ease(t / 0.8); x.globalAlpha = k; T(tx[0] || "", W / 2, H * 0.42, 70, "#fff"); x.globalAlpha = 1; mono("TAP TO FIND OUT", W / 2, H * 0.58 + Math.sin(t * 4) * 5, 20, c); }
      else if (t < 5.4) { const k = (t - 2.4) / 3, spin = 18 * (1 - Math.pow(1 - k, 3)); x.save(); x.translate(W / 2, H * 0.44); names.forEach((n, i) => { const a = (i / 8) * 6.283 + spin; x.save(); x.rotate(a); x.fillStyle = cols[i]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 230, -0.39, 0.39); x.closePath(); x.globalAlpha = 0.9; x.fill(); x.globalAlpha = 1; x.fillStyle = "#04060b"; x.font = "800 28px Figtree, system-ui, sans-serif"; x.textAlign = "right"; x.textBaseline = "middle"; x.fillText(n, 205, 0); x.restore(); }); x.restore(); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(W / 2 + 250, H * 0.44 - 22); x.lineTo(W / 2 + 205, H * 0.44); x.lineTo(W / 2 + 250, H * 0.44 + 22); x.closePath(); x.fill(); }
      else { const k = ease((t - 5.4) / 0.9); x.save(); x.translate(W / 2, H * 0.42); x.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); x.globalAlpha = k; mono("YOUR LINEAGE", 0, -120, 22, "#fff"); T(tx[1] || "", 0, 0, 112, c); x.restore(); x.globalAlpha = k; T(tx[2] || "", W / 2, H * 0.62, 38, "#fff", 600); x.globalAlpha = 1; for (let i = 0; i < 18; i++) { const a = i * 0.349 + t, r = 150 + 90 * ease((t - 5.4) / 1.4); x.fillStyle = rgba(0.7 * (1 - ease((t - 5.4) / 2.4))); x.beginPath(); x.arc(W / 2 + Math.cos(a) * r, H * 0.42 + Math.sin(a) * r, 4, 0, 6.283); x.fill(); } }
    } else if (id === "frequency") {
      for (let k = 0; k < 5; k++) { const ph = (t * 0.45 + k / 5) % 1; x.strokeStyle = rgba(0.6 * (1 - ph)); x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H * 0.42, ph * 340, 0, 6.283); x.stroke(); }
      T(tx[0] || "", W / 2, H * 0.16, 44, "#fff", 700); const raw = String(tx[1] || ""), num = parseFloat(raw.replace(/[^\d.]/g, "")) || 0, suf = raw.replace(/[\d.,\s]/g, ""); const k = ease((t - 0.8) / 3.2); const shown = Math.round(num * k);
      T(String(shown), W / 2, H * 0.42, 190, c, 800); mono(suf || "Hz", W / 2, H * 0.42 + 120, 34, "#fff"); const bars = 24;
      for (let i = 0; i < bars; i++) { const hh = 14 + 60 * Math.abs(Math.sin(t * 3 + i * 0.5)) * k; x.fillStyle = rgba(0.85); x.fillRect(W * 0.12 + i * ((W * 0.76) / bars), H * 0.66 - hh / 2, (W * 0.76) / bars - 6, hh); }
      if (t > 4) { x.globalAlpha = ease((t - 4) / 0.8); T(tx[2] || "", W / 2, H * 0.82, 36, "#fff", 600); x.globalAlpha = 1; }
    } else if (id === "countdown") {
      T(tx[0] || "", W / 2, H * 0.14, 50, "#fff");
      [1, 2, 3].forEach((n, i) => { const k = ease((t - (1 + i * 2.2)) / 0.6); if (k <= 0) return; const yy = H * (0.32 + i * 0.2); x.save(); x.globalAlpha = k; x.translate((1 - k) * -60, 0); x.fillStyle = rgba(0.16); RR(W * 0.08, yy - 62, W * 0.84, 124, 22); x.fill(); x.strokeStyle = rgba(0.7); x.lineWidth = 2; x.stroke(); x.fillStyle = c; x.font = "800 80px Figtree, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(n), W * 0.2, yy); x.restore(); x.globalAlpha = k; T(tx[n] || "", W * 0.58, yy, 36, "#fff", 700, "center", W * 0.5); x.globalAlpha = 1; });
    } else if (id === "intention") {
      for (let k = 0; k < 4; k++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const px = (i / 40) * W, py = H * (0.18 + k * 0.1) + Math.sin(i * 0.3 + t * (0.6 + k * 0.15) + k) * 60; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.strokeStyle = rgba(0.5 - k * 0.08); x.lineWidth = 3; x.shadowColor = c; x.shadowBlur = 24; x.stroke(); }
      x.shadowBlur = 0; const s = String(tx[0] || ""), n = Math.min(s.length, Math.floor(Math.max(0, t - 0.6) * 18));
      T(s.slice(0, n) + (Math.floor(t * 2) % 2 && n < s.length ? "|" : ""), W / 2, H * 0.52, 62, "#fff", 800, "center", W * 0.8);
      if (t > 5) { x.globalAlpha = ease((t - 5) / 0.8); mono(tx[1] || "", W / 2, H * 0.78, 26, c); x.globalAlpha = 1; }
    } else if (id === "cosmic") {
      for (let i = 0; i < 160; i++) { const a = rn(i) * 6.283, d = ((rn(i + 50) + t * 0.18 * (0.5 + rn(i + 9))) % 1), r = d * d * H * 0.7; x.strokeStyle = "rgba(255,255,255," + d + ")"; x.lineWidth = 1 + d * 2; x.beginPath(); x.moveTo(W / 2 + Math.cos(a) * r * 0.82, H * 0.42 + Math.sin(a) * r * 0.82); x.lineTo(W / 2 + Math.cos(a) * r, H * 0.42 + Math.sin(a) * r); x.stroke(); }
      const k = ease((t - 0.8) / 0.8); x.globalAlpha = k; mono((tx[0] || "").toUpperCase(), W / 2, H * 0.22, 26, c); T(tx[1] || "", W / 2, H * 0.52, 54, "#fff", 800, "center", W * 0.82); x.globalAlpha = 1; mono("alienbook", W / 2, H * 0.9, 22, "rgba(255,255,255,.6)");
    } else if (id === "beforeafter") {
      const w = (0.5 + 0.42 * Math.sin(t * 0.8)) * W; x.save(); x.beginPath(); x.rect(0, 0, w, H); x.clip(); x.fillStyle = "#14161b"; x.fillRect(0, 0, W, H); x.fillStyle = "rgba(255,255,255,.05)"; for (let i = 0; i < 40; i++) x.fillRect(rn(i) * W, rn(i + 5) * H, 2, 40 + rn(i + 2) * 80); T(tx[0] || "", w / 2, H * 0.42, 70, "rgba(255,255,255,.7)"); x.restore();
      x.save(); x.beginPath(); x.rect(w, 0, W - w, H); x.clip(); const gg = x.createRadialGradient(W * 0.75, H * 0.4, 0, W * 0.75, H * 0.4, H * 0.7); gg.addColorStop(0, rgba(0.6)); gg.addColorStop(1, "#05070b"); x.fillStyle = gg; x.fillRect(0, 0, W, H); T(tx[1] || "", w + (W - w) / 2, H * 0.42, 70, c); x.restore();
      x.fillStyle = "#fff"; x.shadowColor = c; x.shadowBlur = 20; x.fillRect(w - 2, 0, 4, H); x.shadowBlur = 0; T(tx[2] || "", W / 2, H * 0.82, 36, "#fff", 600);
    } else if (id === "quote") {
      const k = ease(t); x.globalAlpha = k * 0.3; T("“", W * 0.2, H * 0.27, 280, c, 800); x.globalAlpha = 1; const s = String(tx[0] || ""), n = Math.min(s.length, Math.floor(Math.max(0, t - 0.5) * 22)); T(s.slice(0, n), W / 2, H * 0.48, 50, "#fff", 700, "center", W * 0.78);
      const te = s.length / 22 + 0.8; if (t > te) { const a = ease((t - te) / 0.7); x.globalAlpha = a; x.fillStyle = rgba(0.9); x.fillRect(W / 2 - 30, H * 0.69, 60, 3); mono(tx[1] || "", W / 2, H * 0.74, 24, c); x.globalAlpha = 1; }
    } else if (id === "thisorthat") {
      T(tx[0] || "", W / 2, H * 0.13, 46, "#fff", 800, "center", W * 0.84); const win = (String(tx[1] || "").length + String(tx[2] || "").length) % 2;
      ([[1, 0.34], [2, 0.64]] as const).forEach(([n, fy], i) => { const k = ease((t - 0.4 - i * 0.5) / 0.7); if (k <= 0) return; const yy = H * fy, pk = t > 4.2 && win === i; x.save(); x.translate((i ? 1 : -1) * (1 - k) * W * 0.5, 0); x.globalAlpha = k; RR(W * 0.08, yy - H * 0.1, W * 0.84, H * 0.2, 26); x.fillStyle = pk ? rgba(0.35) : rgba(0.12); x.fill(); x.strokeStyle = pk ? c : rgba(0.5); x.lineWidth = pk ? 5 : 2; if (pk) { x.shadowColor = c; x.shadowBlur = 30; } x.stroke(); x.shadowBlur = 0; mono(n === 1 ? "A" : "B", W * 0.16, yy - H * 0.07, 22, c); T(tx[n] || "", W / 2, yy, 40, "#fff", 700, "center", W * 0.7); if (pk) mono("PICK", W * 0.8, yy - H * 0.07, 22, c); x.restore(); });
      const vk = ease((t - 1.1) / 0.5); if (vk > 0) { x.save(); x.globalAlpha = vk; x.fillStyle = "#fff"; x.beginPath(); x.arc(W / 2, H * 0.49, 34, 0, 6.283); x.fill(); x.fillStyle = "#04060b"; x.font = "800 26px Figtree, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("VS", W / 2, H * 0.49 + 1); x.restore(); }
      if (t > 3) { x.globalAlpha = ease((t - 3) / 0.7); T(tx[3] || "", W / 2, H * 0.86, 32, "#fff", 600); x.globalAlpha = 1; }
    } else if (id === "checklist") {
      T(tx[0] || "", W / 2, H * 0.13, 48, "#fff", 800, "center", W * 0.84);
      for (let i = 1; i <= 4; i++) { const st = 0.8 + (i - 1) * 1.3, k = ease((t - st) / 0.5); if (k <= 0) continue; const yy = H * (0.27 + (i - 1) * 0.15); x.save(); x.globalAlpha = k; x.translate((1 - k) * -50, 0); RR(W * 0.08, yy - H * 0.055, W * 0.84, H * 0.11, 18); x.fillStyle = rgba(0.12); x.fill(); x.strokeStyle = rgba(0.5); x.lineWidth = 2; x.stroke(); RR(W * 0.12, yy - 20, 40, 40, 10); x.strokeStyle = c; x.lineWidth = 3; x.stroke(); const ck = ease((t - st - 0.5) / 0.4); if (ck > 0) { x.strokeStyle = c; x.lineWidth = 6; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(W * 0.12 + 9, yy); x.lineTo(W * 0.12 + 9 + 9 * ck, yy + 9 * ck); if (ck > 0.5) x.lineTo(W * 0.12 + 18 + (ck - 0.5) * 2 * 13, yy + 9 - (ck - 0.5) * 2 * 20); x.stroke(); } T(tx[i] || "", W * 0.6, yy, 32, "#fff", 700, "center", W * 0.56); x.restore(); }
      if (t > 6.3) { x.globalAlpha = ease((t - 6.3) / 0.6); mono("SAVE THIS FOR LATER", W / 2, H * 0.9, 22, c); x.globalAlpha = 1; }
    } else if (id === "routine") {
      T(tx[0] || "", W / 2, H * 0.12, 46, "#fff", 800, "center", W * 0.84); const lx = W * 0.16, grow = ease(t / 5.5); x.strokeStyle = rgba(0.45); x.lineWidth = 4; x.beginPath(); x.moveTo(lx, H * 0.26); x.lineTo(lx, H * 0.26 + H * 0.52 * grow); x.stroke();
      ["MORNING", "AFTERNOON", "EVENING"].forEach((lab, i) => { const st = 0.8 + i * 1.7, k = ease((t - st) / 0.6); if (k <= 0) return; const yy = H * (0.31 + i * 0.24); x.save(); x.globalAlpha = k; x.fillStyle = c; x.shadowColor = c; x.shadowBlur = 16; x.beginPath(); x.arc(lx, yy, 14 + 3 * Math.sin(t * 3 + i), 0, 6.283); x.fill(); x.shadowBlur = 0; x.textAlign = "left"; x.textBaseline = "middle"; x.font = "600 20px ui-monospace, monospace"; x.fillStyle = c; x.fillText(lab, lx + 40, yy - 34); x.restore(); x.globalAlpha = k; T(tx[i + 1] || "", lx + 40, yy + 10, 34, "#fff", 700, "left", W * 0.7); x.globalAlpha = 1; });
    } else if (id === "announce") {
      x.save(); x.translate(W / 2, H * 0.4); x.rotate(t * 0.05); x.strokeStyle = rgba(0.25); x.lineWidth = 2; x.setLineDash([6, 14]); for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(0, 0, 150 + i * 60, 0, 6.283); x.stroke(); } x.setLineDash([]); x.restore();
      x.globalAlpha = ease(t / 0.8); mono(String(tx[0] || "").toUpperCase(), W / 2, H * 0.2, 26, c); x.globalAlpha = 1; const hk = ease((t - 0.6) / 0.8); x.globalAlpha = hk; T(tx[1] || "", W / 2, H * 0.4 + (1 - hk) * 30, 66, "#fff", 800, "center", W * 0.84); x.globalAlpha = 1; const uk = ease((t - 1.2) / 0.8); x.fillStyle = c; x.fillRect(W * 0.5 - W * 0.2 * uk, H * 0.54, W * 0.4 * uk, 4);
      if (t > 2) { x.globalAlpha = ease((t - 2) / 0.7); T(tx[2] || "", W / 2, H * 0.62, 36, "#fff", 600, "center", W * 0.8); x.globalAlpha = 1; }
      if (t > 3.4) { const pk = ease((t - 3.4) / 0.6), pu = 1 + 0.04 * Math.sin(t * 5); x.save(); x.translate(W / 2, H * 0.8); x.scale(pk * pu, pk * pu); RR(-190, -34, 380, 68, 34); x.fillStyle = c; x.fill(); x.fillStyle = "#04060b"; x.font = "800 28px Figtree, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(tx[3] || "", 0, 2); x.restore(); }
    } else if (id === "gauge") {
      T(tx[0] || "", W / 2, H * 0.14, 46, "#fff", 800, "center", W * 0.84); const val = Math.max(0, Math.min(100, parseFloat(String(tx[1] || "").replace(/[^\d.]/g, "")) || 0)), k = ease((t - 0.8) / 3), cx = W / 2, cy = H * 0.5, Rr = 210;
      x.lineCap = "round"; x.lineWidth = 36; x.strokeStyle = rgba(0.15); x.beginPath(); x.arc(cx, cy, Rr, Math.PI, 0); x.stroke(); const a = Math.PI + Math.PI * (val / 100) * k; x.strokeStyle = c; x.shadowColor = c; x.shadowBlur = 24; x.beginPath(); x.arc(cx, cy, Rr, Math.PI, a); x.stroke(); x.shadowBlur = 0;
      x.strokeStyle = "#fff"; x.lineWidth = 6; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (Rr - 50), cy + Math.sin(a) * (Rr - 50)); x.stroke(); x.fillStyle = "#fff"; x.beginPath(); x.arc(cx, cy, 14, 0, 6.283); x.fill();
      T(String(Math.round(val * k)), cx, cy + 100, 120, c, 800); mono("0", cx - Rr, cy + 40, 20, "rgba(255,255,255,.6)"); mono("100", cx + Rr, cy + 40, 20, "rgba(255,255,255,.6)");
      if (t > 4.2) { x.globalAlpha = ease((t - 4.2) / 0.7); T(tx[2] || "", W / 2, H * 0.8, 40, "#fff", 700, "center", W * 0.8); x.globalAlpha = 1; }
    } else if (id === "meme") {
      const k = ease(t / 0.5), k2 = ease((t - 1.2) / 0.5);
      const M = (s: string, yy: number, al: number) => { x.save(); x.globalAlpha = al; x.font = "800 58px Figtree, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.lineWidth = 10; x.strokeStyle = "#000"; const ls = wrap(x, String(s).toUpperCase(), W * 0.88); ls.forEach((l, i) => { const y = yy + (i - (ls.length - 1) / 2) * 64; x.strokeText(l, W / 2, y); x.fillStyle = "#fff"; x.fillText(l, W / 2, y); }); x.restore(); };
      for (let i = 0; i < 5; i++) { x.fillStyle = rgba(0.06 + i * 0.015); x.beginPath(); x.arc(W / 2 + Math.sin(t + i) * 80, H / 2 + Math.cos(t * 0.8 + i * 2) * 120, 120 + i * 40, 0, 6.283); x.fill(); }
      const bob = Math.sin(t * 4) * 8; x.save(); x.translate(W / 2, H * 0.5 + bob); x.rotate(Math.sin(t * 2) * 0.05); x.fillStyle = c; x.beginPath(); x.ellipse(0, 0, 95, 115, 0, 0, 6.283); x.fill(); x.fillStyle = "#04060b";
      ([[-1, -18], [1, 18]] as const).forEach(([sg, r]) => { x.save(); x.translate(sg * 38, 12); x.rotate((r * Math.PI) / 180); x.beginPath(); x.ellipse(0, 0, 22, 38, 0, 0, 6.283); x.fill(); x.restore(); }); x.restore();
      M(tx[0] || "", H * 0.17 - (1 - k) * 40, k); M(tx[1] || "", H * 0.84 + (1 - k2) * 40, k2);
    } else if (id === "affirm") {
      for (let i = 0; i < 5; i++) { const ph = (Math.sin(t * 0.9 - i * 0.5) + 1) / 2; x.strokeStyle = rgba(0.5 - i * 0.08); x.lineWidth = 6 - i; x.beginPath(); x.arc(W / 2, H * 0.44, 90 + i * 50 + ph * 34, 0, 6.283); x.stroke(); }
      const g2 = x.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, 170); g2.addColorStop(0, rgba(0.5)); g2.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g2; x.fillRect(0, 0, W, H);
      const k = ease((t - 0.5) / 1.2); x.globalAlpha = k; T(tx[0] || "", W / 2, H * 0.44, 52, "#fff", 700, "center", W * 0.7); x.globalAlpha = 1; mono(t % 4 < 2 ? "BREATHE IN" : "BREATHE OUT", W / 2, H * 0.76, 22, c);
      if (t > 4) { x.globalAlpha = ease((t - 4) / 0.8); mono(tx[1] || "", W / 2, H * 0.88, 24, "rgba(255,255,255,.75)"); x.globalAlpha = 1; }
    }
  }
}

/** Replace {lineage} / {handle} / {name} placeholders in template text. */
export function fillTokens(v: string, who: { lineage: string; handle: string; name: string }) {
  return String(v).replace(/\{lineage\}/g, who.lineage).replace(/\{handle\}/g, "@" + who.handle).replace(/\{name\}/g, who.name);
}

const thumbCache: Record<string, string> = {};
/** Still frame of a template at its most representative moment (cached data URL). */
export function sceneThumb(id: string): string {
  if (thumbCache[id]) return thumbCache[id];
  try {
    const c = document.createElement("canvas"); const e = new ReelEngine(c); e.running = false; e.loadScene(id);
    const S0 = SCENES[id]; const t = FT[S0.family || id] || 3;
    e.p.sceneTexts = S0.slots.map((q) => fillTokens(q[1], { lineage: "Pleiadian", handle: "you", name: "Alex" }));
    e.draw(t, performance.now());
    const u = document.createElement("canvas"); u.width = 270; u.height = 480; u.getContext("2d")!.drawImage(c, 0, 0, 270, 480);
    e.destroy();
    return (thumbCache[id] = u.toDataURL("image/jpeg", 0.82));
  } catch { return ""; }
}
