// All the sound of Every World, made on the spot: engines, the ship, powers, sirens and the music.
type AC = AudioContext;
export type Cue = "jump" | "land" | "shot" | "zap" | "hit" | "thud" | "moo" | "door" | "call" | "arrive" | "signal" | "mission" | "caught" | "light" | "blink" | "power" | "hole" | "click";
const f = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class Sound {
  private ac: AC | null = null; private out!: GainNode; private fx!: GainNode; private mus!: GainNode; private noise!: AudioBuffer;
  private car?: { a: OscillatorNode; b: OscillatorNode; g: GainNode; f: BiquadFilterNode }; private ship?: { a: OscillatorNode; b: OscillatorNode; n: BiquadFilterNode; g: GainNode; ng: GainNode }; private beam?: GainNode; private siren?: { o: OscillatorNode; g: GainNode };
  private next = 0; private i = 0; private drive = 0; private song = 0; on = true;
  /** Call from a tap or a key, so the browser lets sound start. */
  wake() {
    if (this.ac) { if (this.ac.state !== "running") void this.ac.resume(); return; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return;
    const ac = (this.ac = new C()); this.out = ac.createGain(); this.out.gain.value = this.on ? 0.8 : 0; const cp = ac.createDynamicsCompressor(); this.out.connect(cp); cp.connect(ac.destination);
    this.fx = ac.createGain(); this.fx.gain.value = 0.55; this.fx.connect(this.out); this.mus = ac.createGain(); this.mus.gain.value = 0.34; this.mus.connect(this.out);
    const d = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(); d.delayTime.value = 0.34; fb.gain.value = 0.38; lp.type = "lowpass"; lp.frequency.value = 2200; this.mus.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); const w = ac.createGain(); w.gain.value = 0.3; lp.connect(w); w.connect(this.out);
    this.noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const b = this.noise.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
    const osc = (t: OscillatorType, q: number, to: AudioNode | AudioParam) => { const o = ac.createOscillator(); o.type = t; o.frequency.value = q; o.connect(to as AudioNode); o.start(); return o; };
    { const g = ac.createGain(), lf = ac.createBiquadFilter(); g.gain.value = 0; lf.type = "lowpass"; lf.frequency.value = 400; lf.connect(g); g.connect(this.fx); this.car = { a: osc("sawtooth", 50, lf), b: osc("square", 25, lf), g, f: lf }; }
    { const g = ac.createGain(), ng = ac.createGain(), bp = ac.createBiquadFilter(), n = ac.createBufferSource(); g.gain.value = 0; ng.gain.value = 0; bp.type = "bandpass"; bp.Q.value = 0.8; n.buffer = this.noise; n.loop = true; n.connect(bp); bp.connect(ng); ng.connect(this.fx); n.start(); g.connect(this.fx); this.ship = { a: osc("sine", 82, g), b: osc("triangle", 123.6, g), n: bp, g, ng }; }
    { const g = ac.createGain(), am = ac.createGain(), l = osc("sine", 9, am.gain); void l; am.gain.value = 0.5; g.gain.value = 0; osc("sine", 330, am); osc("sine", 497, am); am.connect(g); g.connect(this.fx); this.beam = g; }
    { const g = ac.createGain(); g.gain.value = 0; g.connect(this.fx); this.siren = { o: osc("triangle", 700, g), g }; }
    this.next = ac.currentTime + 0.1;
  }
  mute(v: boolean) { this.on = !v; if (this.ac) this.out.gain.setTargetAtTime(v ? 0 : 0.8, this.ac.currentTime, 0.05); }
  pause(v: boolean) { if (this.ac) void (v ? this.ac.suspend() : this.ac.resume()); }
  stop() { void this.ac?.close(); this.ac = null; }
  private set(p: AudioParam, v: number, k = 0.08) { p.setTargetAtTime(v, this.ac!.currentTime, k); }
  private note(q: number, at: number, len: number, vol: number, type: OscillatorType, to?: number, dest: AudioNode = this.fx, cut?: number) {
    const ac = this.ac!, t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(q, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    if (cut) { const l = ac.createBiquadFilter(); l.type = "lowpass"; l.frequency.setValueAtTime(cut * 2.4, t); l.frequency.exponentialRampToValueAtTime(cut * 0.6, t + len); l.Q.value = 6; o.connect(l); l.connect(g); } else o.connect(g); g.connect(dest); o.start(t); o.stop(t + len + 0.05);
  }
  private burst(at: number, len: number, vol: number, lo: number, hi: number, type: BiquadFilterType = "bandpass", dest: AudioNode = this.fx) { const ac = this.ac!, t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(lo, t); b.frequency.exponentialRampToValueAtTime(hi, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b); b.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + len + 0.02); }
  cue(k: Cue, vol = 1) {
    if (!this.ac || this.ac.state !== "running" || vol < 0.03) return; const n = this.note.bind(this), b = this.burst.bind(this), v = vol;
    if (k === "jump") n(180, 0, 0.18, 0.16 * v, "sine", 340); else if (k === "land") b(0, 0.12, 0.25 * v, 300, 90, "lowpass"); else if (k === "shot") { n(1500, 0, 0.2, 0.22 * v, "sawtooth", 180, this.fx, 2400); b(0, 0.1, 0.12 * v, 3000, 900); } else if (k === "zap") n(900, 0, 0.13, 0.14 * v, "square", 260, this.fx, 1800);
    else if (k === "hit") { b(0, 0.45, 0.8 * v, 900, 70, "lowpass"); n(90, 0, 0.4, 0.6 * v, "sine", 34); } else if (k === "thud") { b(0, 0.16, 0.5 * v, 500, 80, "lowpass"); n(120, 0, 0.15, 0.3 * v, "sine", 50); } else if (k === "moo") { n(150, 0, 0.75, 0.3 * v, "sawtooth", 104, this.fx, 700); n(152, 0.02, 0.7, 0.2 * v, "square", 108, this.fx, 500); } else if (k === "door") { b(0, 0.09, 0.5 * v, 800, 200, "lowpass"); n(95, 0.02, 0.1, 0.4 * v, "sine", 60); }
    else if (k === "call") [0, 0.28, 0.56, 0.84].forEach((a, i) => { n(330 * (1 + i * 0.25), a, 1.1, 0.2 * v, "sine"); n(495 * (1 + i * 0.25), a, 0.9, 0.1 * v, "sine"); }); else if (k === "arrive") { b(0, 1.4, 0.4 * v, 300, 2400); n(60, 0, 1.3, 0.4 * v, "sine", 120); } else if (k === "signal") [72, 79, 84, 91].forEach((q, i) => n(f(q), i * 0.06, 0.5, 0.18 * v, "triangle")); else if (k === "mission") [60, 67, 72, 76, 79, 84].forEach((q, i) => n(f(q), i * 0.09, 0.9, 0.18 * v, "triangle"));
    else if (k === "caught") [55, 51, 48, 43].forEach((q, i) => n(f(q), i * 0.2, 0.6, 0.3 * v, "sawtooth", undefined, this.fx, 700)); else if (k === "light") { n(70, 0, 1.6, 0.6 * v, "sawtooth", 900, this.fx, 1600); b(0, 1.8, 0.5 * v, 200, 6000); } else if (k === "blink") { n(1900, 0, 0.16, 0.2 * v, "sine", 300); n(300, 0.1, 0.18, 0.2 * v, "sine", 1900); } else if (k === "power") { n(220, 0, 0.5, 0.25 * v, "triangle", 660); n(331, 0.05, 0.6, 0.15 * v, "sine", 990); } else if (k === "hole") { n(40, 0, 6, 0.8 * v, "sawtooth", 260, this.fx, 500); b(0, 6, 0.5 * v, 120, 5000); } else n(1200, 0, 0.04, 0.1 * v, "square");
  }
  /** Every frame: how the engines sound now, and the next notes of the music. */
  tick(s: { mode: "foot" | "car" | "ship" | "space" | "tunnel"; speed: number; gas: number; heat: number; beam: boolean; light: number; song: number }) {
    const ac = this.ac; if (!ac || ac.state !== "running") return;
    const c = this.car!, gear = (s.speed % 15) / 15; this.set(c.g.gain, s.mode === "car" ? 0.1 + s.gas * 0.07 : 0); this.set(c.a.frequency, 44 + gear * 62 + s.speed * 1.1); this.set(c.b.frequency, (44 + gear * 62 + s.speed * 1.1) / 2); this.set(c.f.frequency, 260 + s.gas * 500 + s.speed * 12);
    const h = this.ship!, fly = s.mode === "ship" || s.mode === "space"; this.set(h.g.gain, fly ? 0.16 : 0, 0.2); this.set(h.ng.gain, fly ? Math.min(0.3, s.speed * 0.0016) + s.light * 0.2 : 0, 0.2); this.set(h.a.frequency, 72 + Math.min(90, s.speed * 0.4) + s.light * 60, 0.2); this.set(h.b.frequency, 108.5 + Math.min(130, s.speed * 0.6) + s.light * 90, 0.2); this.set(h.n.frequency, 260 + Math.min(2400, s.speed * 9), 0.2);
    this.set(this.beam!.gain, s.beam ? 0.16 : 0, 0.06); this.set(this.siren!.g.gain, s.heat > 0 && s.mode !== "space" ? 0.035 : 0, 0.3); this.siren!.o.frequency.setValueAtTime(650 + 260 * Math.sin(ac.currentTime * 4.2), ac.currentTime);
    this.drive += ((s.mode === "car" || s.heat >= 1 || s.light > 0.3 ? 1 : 0) - this.drive) * 0.02; this.song = s.song;
    // Music: a slow pad everywhere, with bass and drums when you drive, run from someone or go very fast.
    const spb = 60 / 104 / 4; if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
    while (this.next < ac.currentTime + 0.18) {
      const at = this.next - ac.currentTime, i = this.i++, st = i % 16, bar = Math.floor(i / 16) % 8, d = this.drive, PROG = [[45, 41, 48, 43], [42, 38, 45, 40], [40, 45, 43, 47]][this.song % 3], root = PROG[Math.floor(bar / 2)], minor = [[1, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 1]][this.song % 3][Math.floor(bar / 2)], ch = [0, minor ? 3 : 4, 7, 12];
      if (st === 0 && bar % 2 === 0) for (const q of ch) { this.note(f(root + 12 + q), at, spb * 34, 0.075, "sawtooth", undefined, this.mus, 420); this.note(f(root + 12 + q) * 1.004, at, spb * 34, 0.06, "triangle", undefined, this.mus); }
      if (d < 0.5 && st % 8 === 4 && (bar + st) % 3 !== 0) this.note(f(root + 24 + ch[(i >> 2) % 4]), at, 1.6, 0.07, "sine", undefined, this.mus);
      if (d > 0.35) { const g = Math.min(1, d); this.note(f(root - 12 + (st % 4 === 2 ? 12 : 0)), at, spb * 1.5, 0.26 * g, "sawtooth", undefined, this.mus, 380 + st * 22); if (st % 4 === 0) { this.note(150, at, 0.22, 0.6 * g, "sine", 42, this.mus); } if (st % 8 === 4) this.burst(at, 0.17, 0.26 * g, 1800, 900, "bandpass", this.mus); if (st % 2 === 0) this.burst(at, 0.035, 0.09 * g, 9000, 8000, "highpass", this.mus); if (bar >= 4) { const a = [0, 2, 1, 3, 2, 1, 3, 2][st % 8]; this.note(f(root + 24 + ch[a]), at, spb * 1.8, 0.07 * g, "square", undefined, this.mus, 1500); } }
      this.next += spb;
    }
  }
}
