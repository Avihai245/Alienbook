// All the sound of Every World: recorded engines, rain, streets and rockets, small made-up sounds for powers, and the radio.
import { NEWS, STATIONS, aloud, onAir, running, turnDial, type Station } from "../radio";
type AC = AudioContext;
export type Cue = "jump" | "land" | "shot" | "zap" | "hit" | "thud" | "moo" | "door" | "call" | "arrive" | "signal" | "mission" | "caught" | "light" | "blink" | "power" | "hole" | "click" | "horn" | "step" | "pass" | "leave" | "sonic" | "count" | "go" | "till" | "slow" | "fast" | "scan" | "stunt";
/** What the ears need to know this frame. */
export type Heard = { mode: "foot" | "car" | "ship" | "space" | "tunnel"; speed: number; gas: number; heat: number; beam: boolean; light: number; electric?: boolean; slip?: number; rain?: number; /** 0 to 1: how much street there is around you. */ town?: number; /** Rockets and take-off, 0 to 1. */ rumble?: number; /** Slow motion, 0 to 1. */ slow?: number };
const f = (n: number) => 440 * Math.pow(2, (n - 69) / 12), AT = "/games/worlds/";
/** Recorded loops and how long each one is, in seconds. The file has a fifth of a second more on both sides, so the seam is never heard. */
const LOOPS = { city: 30, drone: 6.6, engine: 3.6, motor: 2.8, rain: 6, rocket: 9, skid: 2.1 }, SHOTS = ["horn", "jump", "crash"] as const, GEARS = [0, 9, 17, 26, 37, 50, 90];
type Loop = { g: GainNode; f: BiquadFilterNode; src: AudioBufferSourceNode | null };

export class Sound {
  private end: AudioNode | null = null; private dest: MediaStreamAudioDestinationNode | null = null; private ac: AC | null = null; private out!: GainNode; private fx!: GainNode; private muff!: BiquadFilterNode; private slow = 0; private noise!: AudioBuffer; private loops = {} as Record<keyof typeof LOOPS, Loop>; private shots: Partial<Record<(typeof SHOTS)[number], AudioBuffer>> = {};
  private ship?: { a: OscillatorNode; b: OscillatorNode; g: GainNode }; private wind?: { g: GainNode; f: BiquadFilterNode }; private road?: GainNode; private beam?: GainNode; private siren?: { o: OscillatorNode; g: GainNode };
  private el: HTMLAudioElement | null = null; private air!: GainNode; private tuned: string | null = null; private track = 0; private want = false; private gear = 0; private shift = 0; private held = false; on = true; private vol = 0.8;
  /** The station you chose, or null for off. */
  station: string | null = "pulsar"; onStation: (s: Station | null, title: string) => void = () => {};
  /** Call from a tap or a key, so the browser lets sound start. */
  wake() {
    if (this.ac) { if (this.ac.state !== "running" && !this.held) void this.ac.resume(); if (this.want && this.el?.paused && this.tuned && !this.held) void this.el.play().catch(() => {}); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return;
    const ac = (this.ac = new C()); this.out = ac.createGain(); this.out.gain.value = this.on ? this.vol : 0; const cp = ac.createDynamicsCompressor(); this.out.connect(cp); cp.connect(ac.destination); this.end = cp;
    this.fx = ac.createGain(); this.fx.gain.value = 0.55; this.muff = ac.createBiquadFilter(); this.muff.type = "lowpass"; this.muff.frequency.value = 20000; this.fx.connect(this.muff); this.muff.connect(this.out); this.air = ac.createGain(); this.air.gain.value = 0; this.air.connect(this.out);
    this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const b = this.noise.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
    const osc = (t: OscillatorType, q: number, to: AudioNode | AudioParam) => { const o = ac.createOscillator(); o.type = t; o.frequency.value = q; o.connect(to as AudioNode); o.start(); return o; };
    const hiss = (type: BiquadFilterType, q: number, Q: number) => { const g = ac.createGain(), bp = ac.createBiquadFilter(), n = ac.createBufferSource(); g.gain.value = 0; bp.type = type; bp.frequency.value = q; bp.Q.value = Q; n.buffer = this.noise; n.loop = true; n.connect(bp); bp.connect(g); g.connect(this.fx); n.start(); return { g, f: bp }; };
    { const g = ac.createGain(); g.gain.value = 0; g.connect(this.fx); this.ship = { a: osc("sine", 82, g), b: osc("triangle", 123.6, g), g }; } this.wind = hiss("bandpass", 500, 0.5); this.road = hiss("lowpass", 240, 0.4).g;
    { const g = ac.createGain(), am = ac.createGain(), l = osc("sine", 9, am.gain); void l; am.gain.value = 0.5; g.gain.value = 0; osc("sine", 330, am); osc("sine", 497, am); am.connect(g); g.connect(this.fx); this.beam = g; }
    { const g = ac.createGain(); g.gain.value = 0; g.connect(this.fx); this.siren = { o: osc("triangle", 700, g), g }; }
    const get = async (n: string) => { const r = await fetch(`${AT}sound/${n}.mp3`); if (!r.ok) throw new Error(n); return ac.decodeAudioData(await r.arrayBuffer()); };
    for (const k of Object.keys(LOOPS) as (keyof typeof LOOPS)[]) { const g = ac.createGain(), lp = ac.createBiquadFilter(), l: Loop = { g, f: lp, src: null }; g.gain.value = 0; lp.type = "lowpass"; lp.frequency.value = 16000; lp.connect(g); g.connect(this.fx); this.loops[k] = l; void get(k).then((q) => { if (this.ac !== ac) return; const s = ac.createBufferSource(); s.buffer = q; s.loop = true; s.loopStart = 0.2; s.loopEnd = 0.2 + LOOPS[k]; s.connect(lp); s.start(0, 0.2 + Math.random() * LOOPS[k] * 0.9); l.src = s; }).catch(() => {}); }
    for (const k of SHOTS) void get(k).then((q) => (this.shots[k] = q)).catch(() => {});
    this.el = new Audio(); this.el.preload = "none"; ac.createMediaElementSource(this.el).connect(this.air); this.el.addEventListener("ended", () => { const s = STATIONS.find((x) => x.key === this.tuned); if (!s) return; if (running(s)[this.track] === NEWS) this.read(s); else this.play(s, this.track + 1, 0); });
  }
  /** Everything you hear, for a film. */
  tap(): MediaStream | null { if (!this.ac || !this.end) return null; this.dest ??= this.ac.createMediaStreamDestination(); this.end.connect(this.dest); return this.dest.stream; }
  mute(v: boolean) { this.on = !v; if (v) { if (this.hush()) this.tuned = null; } else this.again(); if (this.ac) this.out.gain.setTargetAtTime(v ? 0 : this.vol, this.ac.currentTime, 0.05); }
  pause(v: boolean) { this.held = v; if (!this.ac) return; if (v && this.hush()) this.tuned = null; void (v ? this.ac.suspend() : this.ac.resume()); if (v) this.el?.pause(); else if (this.want && this.tuned) void this.el?.play().catch(() => {}); else this.again(); }
  /** Back on the air, after the robot was cut off. */
  private again() { if (this.want && !this.tuned && this.station && !this.held) this.start(); }
  stop() { this.hush(); this.el?.pause(); this.el?.removeAttribute("src"); this.el = null; void this.ac?.close(); this.ac = null; }

  // ——— the radio ———
  /** Today's headlines, and the next one to read. */
  titles: string[] = []; private nextTitle = 0; private reading = 0;
  /** The robot reads two headlines. Where a device has no voice, the music just goes on. */
  private read(s: Station) {
    const id = ++this.reading, on = () => this.reading === id, done = () => { if (on()) { this.reading = 0; if (this.tuned === s.key && this.want) this.play(s, this.track + 1, 0); } }, v = typeof speechSynthesis === "undefined" ? null : speechSynthesis;
    if (!v || !this.on || this.held || !this.titles.length) { done(); return; } let n = Math.min(2, this.titles.length), wait: ReturnType<typeof setTimeout>;
    const next = () => { clearTimeout(wait); if (!on()) return; if (!n--) { done(); return; } const title = this.titles[this.nextTitle++ % this.titles.length], u = new SpeechSynthesisUtterance(aloud(title)); u.lang = "en-US"; u.pitch = 0.45; u.rate = 0.95; u.volume = 0.9; u.onend = next; u.onerror = done; wait = setTimeout(() => { if (on()) { v.cancel(); done(); } }, 16_000); this.onStation(s, title); v.speak(u); }; next();
  }
  private hush() { if (!this.reading) return false; this.reading = 0; speechSynthesis.cancel(); return true; }
  /** The next station on the dial, or the one you name. */
  tune(to: string | null | 1 | -1) { this.hush(); this.station = to === 1 || to === -1 ? turnDial(this.station, to) : to; if (this.ac?.state === "running") this.burst(0, 0.28, 0.16, 2600, 1100); this.tuned = null; if (this.want) this.start(); else this.tell(); }
  private tell() { const s = STATIONS.find((x) => x.key === this.station) ?? null; this.onStation(s, s ? running(s)[this.track % running(s).length].title : ""); }
  private start() { const s = STATIONS.find((x) => x.key === this.station); if (!s) { this.el?.pause(); this.tuned = null; this.track = 0; this.tell(); return; } const a = onAir(s, Date.now() / 1000); this.play(s, a.i, a.at); }
  private play(s: Station, i: number, at: number) { const e = this.el; if (!e) return; const l = running(s); this.track = i % l.length; this.tuned = s.key; e.src = `${AT}radio/${l[this.track].file}.mp3`; if (at > 1) e.addEventListener("loadedmetadata", () => { e.currentTime = Math.min(at, Math.max(0, e.duration - 3)); }, { once: true }); if (!this.held) void e.play().catch(() => {}); if (l[this.track] !== s.dj || at > 0) this.tell(); }

  private set(p: AudioParam, v: number, k = 0.08) { p.setTargetAtTime(v, this.ac!.currentTime, k); }
  private loop(k: keyof typeof LOOPS, vol: number, rate = 1, cut = 16000, t = 0.08) { const l = this.loops[k]; if (!l?.src) return; this.set(l.g.gain, vol, t); this.set(l.src.playbackRate, rate * (1 - this.slow * 0.5), t); this.set(l.f.frequency, cut, t); }
  private shotOf(k: (typeof SHOTS)[number], vol: number, rate = 1) { const q = this.shots[k], ac = this.ac!; if (!q) return false; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = q; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.fx); s.start(); return true; }
  private note(q: number, at: number, len: number, vol: number, type: OscillatorType, to?: number, dest: AudioNode = this.fx, cut?: number) {
    const ac = this.ac!, t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(q, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    if (cut) { const l = ac.createBiquadFilter(); l.type = "lowpass"; l.frequency.setValueAtTime(cut * 2.4, t); l.frequency.exponentialRampToValueAtTime(cut * 0.6, t + len); l.Q.value = 6; o.connect(l); l.connect(g); } else o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.05);
  }
  private burst(at: number, len: number, vol: number, lo: number, hi: number, type: BiquadFilterType = "bandpass", soft = 0) { const ac = this.ac!, t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(lo, t); b.frequency.exponentialRampToValueAtTime(hi, t + len); if (soft) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + soft); } else g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(this.fx); s.start(t, Math.random()); s.stop(t + len + 0.02); }
  cue(k: Cue, vol = 1) {
    if (!this.ac || this.ac.state !== "running" || vol < 0.03) return; const n = this.note.bind(this), b = this.burst.bind(this), v = vol;
    if (k === "slow") { b(0, 0.9, 0.5 * v, 2600, 90, "lowpass"); n(220, 0, 1.1, 0.4 * v, "sine", 42, this.out); return; } if (k === "fast") { b(0, 0.5, 0.4 * v, 160, 3200, "bandpass", 0.2); n(60, 0, 0.5, 0.3 * v, "sine", 240, this.out); return; } if (k === "stunt") { b(0, 0.75, 0.6 * v, 300, 2600, "bandpass", 0.3); n(120, 0, 0.7, 0.22 * v, "sawtooth", 340, this.fx, 900); return; } if (k === "scan") { n(620, 0, 1.2, 0.07 * v, "sine", 1240); n(930, 0.1, 1, 0.04 * v, "sine", 1860); return; }
    if (k === "jump") n(180, 0, 0.18, 0.1 * v, "sine", 300); else if (k === "land") b(0, 0.14, 0.3 * v, 300, 90, "lowpass"); else if (k === "step") b(0, 0.07, (0.1 + Math.random() * 0.05) * v, 700 + Math.random() * 500, 180, "lowpass"); else if (k === "shot") { n(1500, 0, 0.2, 0.22 * v, "sawtooth", 180, this.fx, 2400); b(0, 0.1, 0.12 * v, 3000, 900); } else if (k === "zap") n(900, 0, 0.13, 0.14 * v, "square", 260, this.fx, 1800);
    else if (k === "hit") { if (!this.shotOf("crash", 0.95 * v, 0.9 + Math.random() * 0.2)) b(0, 0.45, 0.8 * v, 900, 70, "lowpass"); n(90, 0, 0.35, 0.45 * v, "sine", 34); } else if (k === "thud") { b(0, 0.16, 0.5 * v, 500, 80, "lowpass"); n(120, 0, 0.15, 0.3 * v, "sine", 50); } else if (k === "moo") { n(150, 0, 0.75, 0.3 * v, "sawtooth", 104, this.fx, 700); n(152, 0.02, 0.7, 0.2 * v, "square", 108, this.fx, 500); } else if (k === "door") { b(0, 0.09, 0.5 * v, 800, 200, "lowpass"); n(95, 0.02, 0.1, 0.4 * v, "sine", 60); }
    else if (k === "horn") this.shotOf("horn", 0.4 * v, 0.86 + Math.random() * 0.34); else if (k === "pass") b(0, 0.55, 0.34 * v, 1100, 260, "bandpass", 0.16); else if (k === "leave") { this.shotOf("jump", 0.9 * v, 0.7); n(46, 0, 1.6, 0.5 * v, "sine", 90); } else if (k === "sonic") { b(0, 0.9, 1.1 * v, 500, 50, "lowpass"); n(70, 0, 0.7, 0.8 * v, "sine", 26); }
    else if (k === "count") n(440, 0, 0.22, 0.3 * v, "square", undefined, this.fx, 1600); else if (k === "go") { n(880, 0, 0.7, 0.3 * v, "square", undefined, this.fx, 2400); n(1320, 0, 0.6, 0.12 * v, "sine"); } else if (k === "till") [84, 91, 96].forEach((q, i) => n(f(q), i * 0.07, 0.4, 0.14 * v, "sine"));
    else if (k === "call") [0, 0.28, 0.56, 0.84].forEach((a, i) => { n(330 * (1 + i * 0.25), a, 1.1, 0.2 * v, "sine"); n(495 * (1 + i * 0.25), a, 0.9, 0.1 * v, "sine"); }); else if (k === "arrive") { b(0, 1.4, 0.4 * v, 300, 2400); n(60, 0, 1.3, 0.4 * v, "sine", 120); } else if (k === "signal") [72, 79, 84, 91].forEach((q, i) => n(f(q), i * 0.06, 0.5, 0.18 * v, "triangle")); else if (k === "mission") [60, 67, 72, 76, 79, 84].forEach((q, i) => n(f(q), i * 0.09, 0.9, 0.18 * v, "triangle"));
    else if (k === "caught") [55, 51, 48, 43].forEach((q, i) => n(f(q), i * 0.2, 0.6, 0.3 * v, "sawtooth", undefined, this.fx, 700)); else if (k === "light") { this.shotOf("jump", 1.3 * v); n(70, 0, 1.6, 0.5 * v, "sawtooth", 900, this.fx, 1600); b(0, 1.8, 0.4 * v, 200, 6000); } else if (k === "blink") { n(1900, 0, 0.16, 0.2 * v, "sine", 300); n(300, 0.1, 0.18, 0.2 * v, "sine", 1900); } else if (k === "power") { n(220, 0, 0.5, 0.25 * v, "triangle", 660); n(331, 0.05, 0.6, 0.15 * v, "sine", 990); } else if (k === "hole") { this.shotOf("jump", 1.2 * v, 0.5); n(40, 0, 6, 0.8 * v, "sawtooth", 260, this.fx, 500); b(0, 6, 0.5 * v, 120, 5000); } else if (k === "click") n(1200, 0, 0.04, 0.1 * v, "square");
  }
  /** Every frame: how everything around you sounds now, and whether the radio is on. */
  tick(s: Heard) {
    const ac = this.ac; if (!ac || ac.state !== "running") return; this.slow = s.slow ?? 0; this.set(this.muff.frequency, 20000 * Math.pow(0.045, this.slow), 0.12); if (this.el) { this.el.preservesPitch = false; const q = Math.round((1 - this.slow * 0.38) * 50) / 50; if (this.el.playbackRate !== q) this.el.playbackRate = q; } const car = s.mode === "car", fly = s.mode === "ship" || s.mode === "space", v = s.speed, inside = car || fly, town = s.town ?? 0;
    // The engine climbs through its gears; an electric motor only sings higher.
    let g = 0; while (g < 5 && v > GEARS[g + 1]) g++; if (g !== this.gear) { if (g > this.gear) this.shift = ac.currentTime + 0.16; this.gear = g; } const rpm = Math.min(1, 0.32 + 0.68 * ((v - GEARS[g]) / (GEARS[g + 1] - GEARS[g]))) * (g || v > 1 ? 1 : 0.5), dip = ac.currentTime < this.shift ? 0.35 : 1, petrol = car && !s.electric;
    this.loop("engine", petrol ? (0.2 + s.gas * 0.3) * dip : 0, 0.55 + rpm * 1.05 + g * 0.05, 500 + s.gas * 3600 + rpm * 2200); this.loop("motor", car && s.electric ? 0.05 + Math.min(0.2, v * 0.004) + s.gas * 0.09 : 0, 0.4 + Math.min(1.7, v * 0.031), 1800 + v * 90);
    this.loop("skid", car ? Math.min(0.6, Math.max(0, (s.slip ?? 0) - 2.2) * 0.12) : 0, 0.92 + Math.min(0.2, v * 0.005), 9000, 0.05); this.set(this.road!.gain, car ? Math.min(0.7, v * 0.017) : 0); { const w = this.wind!, a = s.mode === "space" ? 0 : fly ? Math.min(0.55, v * 0.0042) : Math.min(0.32, (v * v) / 7600); this.set(w.g.gain, a, 0.15); this.set(w.f.frequency, 320 + Math.min(1500, v * 13), 0.15); }
    this.loop("city", s.mode === "tunnel" || s.mode === "space" ? 0 : town * (inside ? 0.45 : 1.15), 1, inside ? 900 : 12000, 0.4); this.loop("rain", (s.rain ?? 0) * (s.mode === "space" || s.mode === "tunnel" ? 0 : inside ? 0.75 : 0.95), 1, inside ? 1500 : 12000, 0.4);
    const h = this.ship!; this.set(h.g.gain, fly ? 0.09 : 0, 0.2); this.set(h.a.frequency, 72 + Math.min(90, v * 0.4) + s.light * 60, 0.2); this.set(h.b.frequency, 108.5 + Math.min(130, v * 0.6) + s.light * 90, 0.2); this.loop("drone", s.mode === "tunnel" ? 0.7 : fly ? 0.26 + s.light * 0.35 : 0, 0.8 + Math.min(0.5, v * 0.002) + s.light * 0.5, 3000 + s.light * 6000, 0.25); this.loop("rocket", Math.min(1, (s.rumble ?? 0) + s.light * 0.35), s.mode === "space" ? 0.7 : 1, s.mode === "space" ? 500 : 9000, 0.2);
    this.set(this.beam!.gain, s.beam ? 0.16 : 0, 0.06); this.set(this.siren!.g.gain, s.heat > 0 ? (s.mode === "space" ? 0.016 : 0.035) : 0, 0.3); this.siren!.o.frequency.setValueAtTime((650 + 260 * Math.sin(ac.currentTime * (4.2 - this.slow * 3))) * (1 - this.slow * 0.45), ac.currentTime);
    // The radio plays where there is a dashboard, and ducks when the sky is loud.
    const want = inside || (s.mode === "tunnel" && this.want); if (want !== this.want) { this.want = want; if (want) this.start(); else { this.hush(); setTimeout(() => { if (!this.want) this.el?.pause(); }, 900); } } this.set(this.air.gain, want ? (s.mode === "tunnel" ? 0.12 : s.light > 0.5 ? 0.3 : 0.62) : 0, want ? 0.35 : 0.18);
  }
}
