// Sound Healing synth — port of SoundHealing.dc.html's WebAudio engine. Every track is generated live:
// a carrier tone, a binaural pair (different tone per ear), a just-intonation pad, optional noise beds,
// slow pulses and struck singing bowls, through a compressor, convolution reverb and an analyser.
// Two kinds of music sit on top of that: melodies played live by the engine, tuned to the track's own tone, and
// composed pieces in public/audio (AI-generated, labelled as such in the player).

import type { SceneKey } from "./scenes";

export type Category = "lift" | "calm" | "sleep" | "energy" | "focus" | "frequency" | "chakra" | "cosmic" | "songs" | "mind" | "third-eye";
export type Track = {
  id: string; title: string; cat: Category; hz: number; beat: number; desc: string;
  noise?: "pink" | "brown" | "rain" | "waves"; bowls?: boolean; chord?: number[]; pulse?: number; color?: string;
  /** Seconds to breathe in, hold and breathe out. The sound itself swells and falls on this rhythm. */
  breath?: [number, number, number];
  /** A slow melody the engine improvises on a five-note scale built from the track's own tone. */
  melody?: { voice: "piano" | "harp" | "kalimba" | "flute"; bpm: number; /** Fixed steps of the scale, played in order with a rest after them. */ motif?: number[] };
  /** A composed piece. `loop` is the exact loop length in seconds; without it the file plays once through. */
  song?: { src: string; loop?: number };
  /** What to watch while it plays. */
  scene?: SceneKey;
  dur: number; hzLabel: string; durLabel: string;
};
export type Layer = "rain" | "waves" | "wind";
export const LAYERS: { key: Layer; label: string }[] = [{ key: "rain", label: "Rain" }, { key: "waves", label: "Waves" }, { key: "wind", label: "Low wind" }];
export type BreathPhase = "in" | "hold" | "out";
/** Where a breath cycle is at `t` seconds: the phase, and how full the breath is (0 empty to 1 full). */
export function breathAt([i, h, o]: [number, number, number], t: number): { phase: BreathPhase; full: number } {
  const c = i + h + o, x = ((t % c) + c) % c;
  const ease = (p: number) => (1 - Math.cos(Math.PI * p)) / 2;
  if (x < i) return { phase: "in", full: ease(x / i) };
  if (x < i + h) return { phase: "hold", full: 1 };
  return { phase: "out", full: 1 - ease((x - i - h) / o) };
}

const T = (id: string, title: string, cat: Category, hz: number, beat: number, opt: Partial<Track>): Track => {
  const dur = ({ sleep: 3600, calm: 1200, lift: 1200, energy: 900, focus: 2700, frequency: 1200, chakra: 600, cosmic: 1800, songs: 1200, mind: 1500, "third-eye": 900 } as Record<Category, number>)[cat] || 1200;
  return { id, title, cat, hz, beat, desc: "", ...opt, dur: opt.dur ?? dur, durLabel: Math.round((opt.dur ?? dur) / 60) + " min", hzLabel: opt.hzLabel ?? Math.round(hz * 10) / 10 + " Hz · " + beat + " Hz beat" };
};

const song = (file: string, loop?: number) => ({ src: `/audio/${file}.mp3`, loop });

// Titles and notes follow the design; wording that read as a medical claim was softened.
export const TRACKS: Track[] = [
  T("joy528", "528 Hz Joy Restore", "lift", 528, 10, { desc: "Solfeggio 528 Hz with an alpha beat", noise: "pink", bowls: true, chord: [1, 1.5, 2] }),
  T("sun", "Sunrise Glow", "lift", 432, 10, { desc: "Warm major drone, gentle uplift", chord: [1, 1.25, 1.5], bowls: true }),
  T("hope", "Out of the Fog", "lift", 396, 8, { desc: "A low, grounding 396 Hz drone", noise: "brown", chord: [1, 1.5, 2.25] }),
  T("heart639", "Open Heart 639 Hz", "lift", 639, 7.83, { desc: "639 Hz with a 7.83 Hz beat", chord: [1, 1.5], bowls: true }),
  T("calm", "Slow Down", "calm", 174, 6, { desc: "Theta beat for deep calm", noise: "brown", chord: [1, 1.5, 2] }),
  T("ocean", "Ocean Breath", "calm", 432, 7, { desc: "Breathe with slow waves, six per minute", noise: "waves", chord: [1, 1.5], breath: [5, 0, 5] }),
  T("rain", "Rain on the Temple", "calm", 285, 6, { desc: "Soft rain and low bowls", noise: "rain", bowls: true, chord: [1, 2] }),
  T("anx", "4-7-8 Breath Pacer", "calm", 417, 5, { desc: "In for 4, hold for 7, out for 8. The sound rises and falls with you", noise: "pink", chord: [1, 1.333, 2], breath: [4, 7, 8] }),
  T("delta", "Delta Deep Sleep", "sleep", 110, 2, { desc: "2 Hz delta beat for winding down", noise: "brown", chord: [1, 1.5] }),
  T("moon", "Moon Lullaby", "sleep", 216, 3, { desc: "Low, warm and endless", noise: "pink", chord: [1, 1.5, 2] }),
  T("starsleep", "Sleeping Under the Stars", "sleep", 136.1, 3.5, { desc: "136.1 Hz Om tone, starlit drone", chord: [1, 1.5, 3], bowls: true }),
  T("lucid", "Lucid Dream Theta", "sleep", 200, 4.5, { desc: "Theta beat for dreamy rest", noise: "rain", chord: [1, 1.2, 1.5] }),
  T("ignite", "Morning Ignition", "energy", 741, 18, { desc: "Beta beat to wake up body and mind", chord: [1, 1.25, 1.5, 2], pulse: 2 }),
  T("solar", "Solar Plexus Power", "energy", 528, 14, { desc: "Driving 528 Hz core with a beta beat", chord: [1, 1.5, 2], pulse: 1.5 }),
  T("gamma", "Gamma 40 Hz Spark", "energy", 300, 40, { desc: "A bright 40 Hz gamma beat", chord: [1, 1.5] }),
  T("focus", "Deep Focus Alpha", "focus", 400, 10, { desc: "Alpha beat for flow and study", noise: "pink", chord: [1, 1.5] }),
  T("flow", "Creator Flow State", "focus", 432, 12, { desc: "Low beta for creative work", chord: [1, 1.25, 1.5] }),
  T("study", "Library of Alexandria", "focus", 324, 9, { desc: "Quiet, steady, endless focus", noise: "brown", chord: [1, 1.5] }),
  T("ascend", "963 Hz Crown Activation", "frequency", 963, 7.83, { desc: "A bright, airy 963 Hz drone", chord: [1, 1.5, 2], bowls: true }),
  T("852", "852 Hz Third Eye", "frequency", 852, 6.5, { desc: "Intuition and inner vision", chord: [1, 1.5] }),
  T("741", "741 Hz Cleanse", "frequency", 741, 8, { desc: "A clear, bright 741 Hz tone", noise: "pink", chord: [1, 1.5] }),
  T("432", "432 Hz Earth Tuning", "frequency", 432, 7.83, { desc: "432 Hz with a 7.83 Hz Schumann beat", noise: "brown", chord: [1, 1.5, 2] }),
  T("ground", "Barefoot on the Earth", "calm", 256, 7.83, { desc: "Root note with the Schumann beat and soft rain", noise: "rain", chord: [1, 1.5, 2] }),
  T("heartcoh", "Heart Coherence · 0.1 Hz Breath", "calm", 341.3, 6, { desc: "A slow swell to breathe with, six breaths a minute", chord: [1, 1.25, 1.5], bowls: true, breath: [5, 0, 5] }),
  T("womb", "Deep Water Rest", "sleep", 96, 1.5, { desc: "Very low delta beat under slow waves", noise: "waves", chord: [1, 1.5] }),
  T("dawn", "First Light", "lift", 480, 10, { desc: "A bright, open fifth for the first minutes of the day", chord: [1, 1.5, 2, 3], bowls: true }),
  T("clear", "Clear the Static", "focus", 360, 14, { desc: "Low beta over brown noise to quiet a busy head", noise: "brown", chord: [1, 2] }),
  T("lyra", "Lyran Sun Temple", "cosmic", 264, 9, { desc: "Golden, warm and steady", chord: [1, 1.25, 1.5, 2], bowls: true }),
  T("orionb", "Orion Stillness", "cosmic", 150, 5, { desc: "A wide, dark, quiet drone", noise: "brown", chord: [1, 1.5, 2.25] }),
  T("hathor", "Hathor Heart Tones", "cosmic", 639, 7, { desc: "Layered bowls around the heart tone", chord: [1, 1.2, 1.5], bowls: true }),
  T("lemuria", "Lemurian Shoreline", "cosmic", 216, 6, { desc: "Warm waves and a gentle major drone", noise: "waves", chord: [1, 1.25, 1.5] }),
  T("174", "174 Hz Ease", "frequency", 174, 5, { desc: "The lowest Solfeggio tone, soft and steady", noise: "pink", chord: [1, 1.5] }),
  T("285", "285 Hz Renewal", "frequency", 285, 6, { desc: "A calm 285 Hz tone with low bowls", chord: [1, 2], bowls: true }),
  T("om", "Om · 136.1 Hz", "frequency", 136.1, 7.83, { desc: "The Earth-year tone used for Om tuning", chord: [1, 1.5, 2] }),
  T("arct", "Arcturian Healing Chamber", "cosmic", 222, 6.3, { desc: "Blue light chamber drone", chord: [1, 1.414, 2], bowls: true }),
  T("pleia", "Pleiadian Light Bath", "cosmic", 528, 8, { desc: "Shimmering, bright and loving", chord: [1, 1.5, 2.5], bowls: true }),
  T("sirius", "Sirius Water Temple", "cosmic", 288, 7, { desc: "Deep water and starlight", noise: "waves", chord: [1, 1.5] }),
  T("andro", "Andromeda Drift", "cosmic", 180, 4, { desc: "Vast, slow and weightless", chord: [1, 1.5, 2.25] }),
  // Composed music: slow, soft and without drums.
  T("homecoming", "Homecoming", "songs", 220, 0, { desc: "Felt piano and soft strings, a full piece", song: song("homecoming"), dur: 176, hzLabel: "Piano and strings", scene: "aurora", color: "#4fd6a8" }),
  T("firstsun", "The Light Returns", "songs", 220, 0, { desc: "Guitar harmonics and warm piano for a new day", song: song("sunrise", 26.6616), hzLabel: "Guitar and piano · 71 BPM", scene: "dawn", color: "#ffa14a" }),
  T("handpan", "Handpan by the Water", "songs", 220, 0, { desc: "A rolling handpan over slow waves", song: song("handpan", 40), noise: "waves", hzLabel: "Handpan · 71 BPM", scene: "ocean", color: "#4a9eff" }),
  T("lullaby", "Starlight Lullaby", "songs", 220, 0, { desc: "Music box and felt piano to fall asleep to", song: song("lullaby", 30.9456), dur: 2700, hzLabel: "Music box · 63 BPM", scene: "nebula", color: "#7d7bff" }),
  T("templeflute", "Night Temple", "songs", 220, 0, { desc: "Bamboo flute and harp in the dark", song: song("flute", 26.5512), hzLabel: "Bamboo flute · 70 BPM", scene: "flame", color: "#e0833a" }),
  T("rainharp", "Harp in the Rain", "songs", 256, 6, { desc: "A live harp melody that never repeats, under soft rain", noise: "rain", chord: [1, 1.5], melody: { voice: "harp", bpm: 60 }, scene: "ocean" }),
  T("kalimba", "Kalimba Constellation", "songs", 320, 8, { desc: "Small bright notes over a wide drone, always new", chord: [1, 1.5, 2], melody: { voice: "kalimba", bpm: 66 }, scene: "nebula" }),
  // Train your mind
  T("clearmind", "Clear Mind", "mind", 220, 0, { desc: "Electric piano that stays out of your way", song: song("focus", 26.4485), hzLabel: "Electric piano · 73 BPM", scene: "nebula", color: "#20c9b0" }),
  T("quietstudy", "Quiet Study", "mind", 288, 10, { desc: "Sparse piano with an alpha beat for reading", noise: "brown", chord: [1, 1.5], melody: { voice: "piano", bpm: 60 }, scene: "aurora" }),
  T("warmup", "Before You Play", "mind", 360, 14, { desc: "A bright kalimba and a low beta beat to warm up", chord: [1, 1.5, 2], melody: { voice: "kalimba", bpm: 76 }, scene: "lotus" }),
  T("gammamind", "40 Hz Mind", "mind", 240, 40, { desc: "A gamma beat inside a warm drone", noise: "pink", chord: [1, 1.5], scene: "nebula" }),
  // Train your third eye
  T("innereye", "The Opening Eye", "third-eye", 852, 6.5, { desc: "The third eye tone of the Solfeggio tradition, with bowls and flute", chord: [1, 1.5, 2], bowls: true, melody: { voice: "flute", bpm: 50 }, scene: "eye", color: "#7a5cff" }),
  T("candle", "Candle Practice", "third-eye", 136.1, 6, { desc: "Low Om tone for steady flame gazing", chord: [1, 1.5, 2], bowls: true, scene: "flame", color: "#e0833a" }),
  T("innersky", "Inner Sky", "third-eye", 288, 5, { desc: "Theta beat and slow harp, eyes closed", noise: "waves", chord: [1, 1.5], melody: { voice: "harp", bpm: 50 }, scene: "nebula" }),
  T("sixbreaths", "Six Breaths", "third-eye", 256, 7, { desc: "Follow the lotus: five seconds in, five seconds out", noise: "waves", chord: [1, 1.25, 1.5], bowls: true, scene: "lotus", color: "#e45fa8", breath: [5, 0, 5] }),
  ...([["Root", 396, "#e53935"], ["Sacral", 417, "#fb8c00"], ["Solar Plexus", 528, "#fdd835"], ["Heart", 639, "#43a047"], ["Throat", 741, "#1e88e5"], ["Third Eye", 852, "#5e35b1"], ["Crown", 963, "#8e24aa"]] as [string, number, string][])
    .map(([n, hz, col], i) => T("ch" + i, n + " Chakra · " + hz + " Hz", "chakra", hz, [4, 5, 6, 7.83, 8, 9, 10][i], { desc: "Chakra " + (i + 1) + " of 7", bowls: true, chord: [1, 1.5, 2], color: col })),
];

export const trackById = (id: string | null) => TRACKS.find((t) => t.id === id) ?? null;

const CAT_HUE: Record<Category, number> = { lift: 32, calm: 200, sleep: 245, energy: 95, focus: 265, frequency: 290, chakra: 0, cosmic: 185, songs: 20, mind: 165, "third-eye": 262 };
const hueOf = (t: Track) => (CAT_HUE[t.cat] + (Math.round(t.hz * 7) % 80) - 40 + 360) % 360;
/** Generated cover art (no stock photos): concentric rings at the track's frequency in its category hue. */
export function trackArt(t: Track): string {
  const h = t.color ? null : hueOf(t);
  const c1 = t.color ?? `hsl(${h} 85% 58%)`, c2 = t.color ? `${t.color}55` : `hsl(${(h! + 40) % 360} 70% 30%)`;
  const ring = Math.max(6, Math.round(2400 / t.hz));
  return `repeating-radial-gradient(circle at 50% 62%, rgba(255,255,255,.10) 0 1px, transparent 1px ${ring}px), radial-gradient(circle at 50% 62%, ${c1} 0%, transparent 58%), linear-gradient(160deg, ${c2} 0%, #07060d 100%)`;
}
export const trackColor = (t: Track) => t.color ?? `hsl(${hueOf(t)} 85% 62%)`;

/** The pictures shown while a session plays, picked by category when the track names none. */
const CAT_SCENE: Record<Category, SceneKey> = { lift: "dawn", calm: "ocean", sleep: "nebula", energy: "dawn", focus: "aurora", frequency: "lotus", chakra: "lotus", cosmic: "nebula", songs: "aurora", mind: "aurora", "third-eye": "eye" };
export const trackScene = (t: Track): SceneKey => t.scene ?? CAT_SCENE[t.cat];

/** Healing videos: a picture and a piece of music made for each other. They play for as long as the session runs. */
export const VIDEOS: { track: string; title: string; sub: string }[] = [
  { track: "homecoming", title: "Northern Lights", sub: "Piano and strings" },
  { track: "handpan", title: "Moon over Still Water", sub: "Handpan and slow waves" },
  { track: "candle", title: "Candle for the Third Eye", sub: "Steady gazing practice" },
  { track: "innereye", title: "The Opening Eye", sub: "852 Hz, bowls and flute" },
  { track: "sixbreaths", title: "Lotus Breath", sub: "Six breaths a minute" },
  { track: "lullaby", title: "Asleep in the Nebula", sub: "Music box lullaby" },
  { track: "firstsun", title: "The Light Returns", sub: "Sunrise with guitar" },
  { track: "clearmind", title: "Deep Space Focus", sub: "Electric piano for work" },
];

export class SoundEngine {
  /** Called when a composed piece can't be loaded or played. */
  onerror?: () => void;
  /** Called as each note of a motif sounds, with its place in the motif. */
  onnote?: (i: number) => void;
  private el: HTMLAudioElement | null = null; private noteT: ReturnType<typeof setTimeout> | null = null;
  ac?: AudioContext; master?: GainNode; an?: AnalyserNode;
  private rv?: ConvolverNode; private nodes: AudioNode[] | null = null; private bowlT: ReturnType<typeof setTimeout> | null = null;
  private curId: string | null = null; private restart: (() => void)[] = []; // timers that stop on pause and start again on resume
  private live = false;
  private breath: { spec: [number, number, number]; from: number } | null = null;
  private layers = new Map<Layer, { src: AudioScheduledSourceNode; gain: GainNode; extra: AudioScheduledSourceNode[] }>();
  /** Called when the system takes the audio away (a phone call, another app) or gives it back. */
  onInterrupt?: (running: boolean) => void;

  ctx() {
    if (!this.ac) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ac = new AC(); this.master = this.ac.createGain(); this.master.gain.value = 0;
      const comp = this.ac.createDynamicsCompressor(); this.an = this.ac.createAnalyser(); this.an.fftSize = 1024;
      this.master.connect(comp).connect(this.an).connect(this.ac.destination);
      const ac = this.ac;
      ac.onstatechange = () => {
        const st = ac.state as string;
        if (this.live && (st === "interrupted" || st === "suspended")) this.onInterrupt?.(false);
        else if (st === "running" && this.live) this.onInterrupt?.(true);
      };
    }
    if (this.ac.state !== "running") void this.ac.resume().catch(() => undefined);
    return this.ac;
  }
  private noise(kind: NonNullable<Track["noise"]>) {
    const c = this.ac!, len = c.sampleRate * 4, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let l = 0, b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (kind === "brown" || kind === "waves") { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
        else { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * (kind === "rain" ? 0.9 : 0.6); }
      }
    }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
  }
  private reverb() {
    if (this.rv) return this.rv;
    const c = this.ac!, len = c.sampleRate * 4.5, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    const cv = c.createConvolver(); cv.buffer = b; const wet = c.createGain(); wet.gain.value = 0.32; cv.connect(wet).connect(this.master!);
    return (this.rv = cv);
  }
  private build(t: Track) {
    const c = this.ctx(), now = c.currentTime, out = c.createGain();
    out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + (t.melody?.motif ? 0.8 : 4));
    const tone = c.createBiquadFilter(); tone.type = "lowpass"; tone.frequency.value = 3200; tone.Q.value = 0.3; tone.connect(this.master!); tone.connect(this.reverb());
    const nodes: AudioNode[] = [out, tone]; const add = <N extends AudioNode>(n: N) => (nodes.push(n), n);
    this.breath = null;
    if (t.breath) { // the whole sound swells on the breath, sample-accurate and unaffected by a sleeping tab
      const cyc = t.breath[0] + t.breath[1] + t.breath[2], rate = 8000, b = c.createBuffer(1, Math.round(cyc * rate), rate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = breathAt(t.breath, i / rate).full * 0.82;
      const env = add(c.createBufferSource()); env.buffer = b; env.loop = true;
      const g = add(c.createGain()); g.gain.value = 0.18; env.connect(g.gain); out.connect(g).connect(tone); env.start(now);
      this.breath = { spec: t.breath, from: now };
    } else out.connect(tone);
    const sine = (f: number, pan: number, g: number, drift?: number) => {
      const o = add(c.createOscillator()); o.type = "sine"; o.frequency.value = f; const gn = add(c.createGain()); gn.gain.value = g;
      const p = add(c.createStereoPanner()); p.pan.value = pan; o.connect(gn).connect(p).connect(out); o.start(now);
      if (drift) { const l = add(c.createOscillator()); l.frequency.value = drift; const lg = add(c.createGain()); lg.gain.value = g * 0.45; l.connect(lg).connect(gn.gain); l.start(now); }
      return gn;
    };
    const car = t.hz > 300 ? t.hz / 2 : t.hz;
    // Composed pieces carry their own harmony, so no tones are added under them.
    if (t.song) {
      const g = add(c.createGain()); g.gain.value = 0.75; g.connect(out);
      const fail = () => { if (this.curId === t.id && this.live) this.onerror?.(); };
      if (t.song.loop) {
        const loop = t.song.loop, src = add(c.createBufferSource());
        void fetch(t.song.src).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b)).then((buf) => {
          if (this.nodes !== nodes) return; // another track started meanwhile
          // The file holds a little of the loop on both sides, so the codec's padding never reaches the seam.
          src.buffer = buf; src.loop = true; src.loopStart = 0.25; src.loopEnd = 0.25 + loop; src.start(0, 0.25);
        }).catch(fail);
        // A slow filter sweep keeps a repeating phrase from feeling mechanical.
        const f = add(c.createBiquadFilter()); f.type = "lowpass"; f.frequency.value = 2600; f.Q.value = 0.3;
        const l = add(c.createOscillator()); l.frequency.value = 1 / 97; const lg = add(c.createGain()); lg.gain.value = 1500; l.connect(lg).connect(f.frequency); l.start(now);
        src.connect(f).connect(g);
      } else {
        const a = new Audio(t.song.src); a.loop = true; this.el = a;
        add(c.createMediaElementSource(a)).connect(g); a.play().catch(() => { if (this.el === a) fail(); });
      }
    } else {
    sine(t.hz, 0, t.hz > 600 ? 0.05 : 0.075, 0.07);                        // 1) the named carrier, centred
    sine(car, -1, 0.09); sine(car + t.beat, 1, 0.09); // 2) binaural pair
    (t.chord || [1, 1.5]).forEach((r, i) => { const f = (car / 2) * r; sine(f, i % 2 ? 0.35 : -0.35, 0.035, 0.04 + i * 0.023); sine(f * 1.0015, i % 2 ? -0.35 : 0.35, 0.02, 0.06 + i * 0.02); }); // 3) pad
    }
    if (t.noise) {
      const n = add(this.noise(t.noise)); const f = add(c.createBiquadFilter()); f.type = t.noise === "rain" ? "bandpass" : "lowpass";
      f.frequency.value = t.noise === "rain" ? 2400 : t.noise === "waves" ? 420 : 700; f.Q.value = t.noise === "rain" ? 0.5 : 0.7;
      const g = add(c.createGain()); g.gain.value = t.noise === "rain" ? 0.06 : 0.07; n.connect(f).connect(g).connect(out); n.start(now);
      if (t.noise === "waves" && !t.breath) { const l = add(c.createOscillator()); l.frequency.value = 0.1; const lg = add(c.createGain()); lg.gain.value = 0.06; l.connect(lg).connect(g.gain); l.start(now); }
    }
    if (t.pulse) { const l = add(c.createOscillator()); l.frequency.value = t.pulse; const lg = add(c.createGain()); lg.gain.value = 0.12; l.connect(lg).connect(out.gain); l.start(now); }
    if (t.melody) {
      const { voice, bpm } = t.melody, beat = 60 / bpm;
      let root = car; while (root > 330) root /= 2; while (root < 165) root *= 2;
      const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3]; let at = 3, step = 0;
      const VOICE = { piano: [[1, 1], [2, 0.35], [3, 0.12]], harp: [[1, 1], [2, 0.5], [3, 0.25], [4, 0.1]], kalimba: [[2, 1], [5.4, 0.18]], flute: [[1, 1], [2, 0.18]] }[voice];
      const pluck = (n: number, octave: number, gain: number, tt: number) => {
        const dur = voice === "piano" ? 5 : 3.2, pn = c.createStereoPanner(); pn.pan.value = (n / 8 - 0.5) * 0.7; pn.connect(out);
        VOICE.forEach(([p, a]) => {
          const o = c.createOscillator(), g = c.createGain(); o.type = voice === "harp" ? "triangle" : "sine"; o.frequency.value = root * scale[n] * p * octave;
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.1 * a * gain, tt + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, tt + dur / Math.sqrt(p));
          o.connect(g).connect(pn); o.start(tt); o.stop(tt + dur + 0.1);
        });
      };
      const motif = t.melody.motif;
      const phrase = () => { // the same notes every time, answered an octave up on every second pass
        if (!this.live || this.curId !== t.id || !motif?.length) return;
        const span = motif.length + 2, i = step % span, again = Math.floor(step / span) % 2 === 1; step++;
        if (i < motif.length) { const tt = c.currentTime + 0.03; pluck(motif[i], 1, 1, tt); if (again) pluck(motif[i], 2, 0.3, tt + beat / 2); if (i === 0) pluck(0, 0.5, 0.8, tt); this.onnote?.(i); }
        this.noteT = setTimeout(phrase, beat * 1000);
      };
      const note = () => {
        if (!this.live || this.curId !== t.id) return;
        // Small steps, a rest now and then, and a return home every eight beats: a tune, not a random scatter.
        const home = step % 8 === 0, long = voice === "flute"; step++;
        if (home || Math.random() < (long ? 0.5 : 0.72)) {
          at = home ? [0, 3, 5][Math.floor(Math.random() * 3)] : Math.max(0, Math.min(scale.length - 1, at + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
          const tt = c.currentTime + 0.05, dur = long ? beat * 2.6 : voice === "piano" ? 5 : 3.2, pn = c.createStereoPanner(); pn.pan.value = (at / 8 - 0.5) * 0.7; pn.connect(out);
          VOICE.forEach(([p, a]) => {
            const o = c.createOscillator(); o.type = voice === "harp" ? "triangle" : "sine"; o.frequency.value = root * scale[at] * p; const g = c.createGain(), peak = 0.085 * a;
            g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(peak, tt + (long ? 0.5 : 0.012));
            if (long) { g.gain.setValueAtTime(peak, tt + dur * 0.55); g.gain.linearRampToValueAtTime(0.0001, tt + dur); } else g.gain.exponentialRampToValueAtTime(0.0001, tt + dur / Math.sqrt(p));
            o.connect(g).connect(pn); o.start(tt); o.stop(tt + dur + 0.1);
          });
        }
        this.noteT = setTimeout(note, beat * 1000 * (long ? 2 : 1));
      };
      const go = motif ? phrase : note;
      this.noteT = setTimeout(go, motif ? 500 : 2000); this.restart.push(() => { if (this.noteT) clearTimeout(this.noteT); go(); });
    }
    if (t.bowls) {
      const strike = () => {
        if (!this.live || this.curId !== t.id) return;
        const tt = c.currentTime + 0.05; const f0 = t.hz * [0.5, 0.75, 1, 0.667][Math.floor(Math.random() * 4)];
        ([[1, 0.07, 14], [2.71, 0.025, 8], [5.12, 0.01, 5], [8.84, 0.004, 3]] as const).forEach(([p, a, dur]) => {
          const o = c.createOscillator(); o.type = "sine"; o.frequency.value = f0 * p; const o2 = c.createOscillator(); o2.frequency.value = f0 * p * 1.004;
          const g = c.createGain(); g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(a, tt + 0.015); g.gain.exponentialRampToValueAtTime(0.00008, tt + dur);
          const pn = c.createStereoPanner(); pn.pan.value = Math.random() * 0.8 - 0.4; o.connect(g); o2.connect(g); g.connect(pn).connect(out);
          o.start(tt); o2.start(tt); o.stop(tt + dur + 0.2); o2.stop(tt + dur + 0.2);
        });
        this.bowlT = setTimeout(strike, 9000 + Math.random() * 8000);
      };
      this.bowlT = setTimeout(strike, 2500); this.restart.push(() => { if (this.bowlT) clearTimeout(this.bowlT); this.bowlT = setTimeout(strike, 1500); });
    }
    return nodes;
  }
  private stopNodes() {
    if (this.bowlT) clearTimeout(this.bowlT);
    if (this.noteT) clearTimeout(this.noteT);
    this.restart = [];
    const el = this.el; this.el = null; if (el) setTimeout(() => { el.pause(); el.removeAttribute("src"); el.load(); }, 1700);
    const old = this.nodes; this.nodes = null; if (!old || !this.ac) return;
    try { (old[0] as GainNode).gain.setTargetAtTime(0, this.ac.currentTime, 0.4); } catch { /* closed */ }
    setTimeout(() => old.forEach((n) => { try { (n as AudioScheduledSourceNode).stop?.(); } catch { /* not started */ } try { n.disconnect(); } catch { /* gone */ } }), 1800);
  }
  /** Start a track (or resume it), fading the master to `vol` (0–100). */
  play(t: Track, vol: number) {
    const c = this.ctx(), was = this.live; this.live = true;
    if (this.curId !== t.id || !this.nodes) { this.stopNodes(); this.curId = t.id; this.nodes = this.build(t); }
    else if (!was) { this.el?.play().catch(() => this.onerror?.()); this.restart.forEach((f) => f()); } // back from a pause
    this.master!.gain.cancelScheduledValues(c.currentTime); this.master!.gain.setTargetAtTime((vol / 100) * 0.9, c.currentTime, 1.2);
  }
  /** Background layers (rain, waves, low wind) that sit under any track; 0 to 1. */
  setLayer(k: Layer, v: number) {
    if (!this.ac || !this.master) return; const c = this.ac;
    let l = this.layers.get(k);
    if (!l) {
      if (v <= 0) return;
      const src = this.noise(k === "wind" ? "brown" : k), f = c.createBiquadFilter(), gain = c.createGain(), extra: AudioScheduledSourceNode[] = [];
      f.type = k === "rain" ? "bandpass" : "lowpass"; f.frequency.value = k === "rain" ? 2400 : k === "waves" ? 480 : 260; f.Q.value = 0.5; gain.gain.value = 0;
      const swell = c.createGain(); src.connect(f).connect(swell).connect(gain).connect(this.master);
      if (k !== "rain") { const o = c.createOscillator(), og = c.createGain(); o.frequency.value = k === "waves" ? 0.1 : 0.05; og.gain.value = 0.45; swell.gain.value = 0.55; o.connect(og).connect(swell.gain); o.start(); extra.push(o); }
      src.start(); l = { src, gain, extra }; this.layers.set(k, l);
    }
    l.gain.gain.setTargetAtTime(v * (k === "rain" ? 0.16 : 0.3), c.currentTime, 0.4);
  }
  /** One soft bowl, to mark the end of a session. */
  bell() {
    if (!this.ac || !this.master) return; const c = this.ac, tt = c.currentTime + 0.05;
    ([[1, 0.22, 7], [2.71, 0.08, 4], [5.12, 0.03, 2.5]] as const).forEach(([p, a, dur]) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 264 * p;
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(a, tt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, tt + dur);
      o.connect(g).connect(this.master!); o.start(tt); o.stop(tt + dur + 0.1);
    });
  }
  /** The breath the sound is on right now, or null when the track is not a breathing track. */
  breathNow() { return this.breath && this.ac ? { spec: this.breath.spec, ...breathAt(this.breath.spec, this.ac.currentTime - this.breath.from) } : null; }
  pause() {
    if (!this.ac || !this.master) return; this.live = false; const c = this.ac;
    this.master.gain.setTargetAtTime(0, c.currentTime, 0.3);
    setTimeout(() => { if (!this.live) { this.el?.pause(); void c.suspend(); } }, 900);
  }
  resume(vol: number) {
    if (!this.ac || !this.master) return; this.live = true; void this.ac.resume().catch(() => undefined);
    this.el?.play().catch(() => this.onerror?.()); this.restart.forEach((f) => f());
    this.master.gain.setTargetAtTime((vol / 100) * 0.9, this.ac.currentTime, 0.6);
  }
  /** Slow fade-out (sleep timer) or quick stop; tears the graph down afterwards. */
  stop(slow = false) {
    if (!this.ac || !this.master) return; this.live = false; const c = this.ac;
    this.master.gain.setTargetAtTime(0, c.currentTime, slow ? 4 : 0.3);
    setTimeout(() => { if (!this.live) { this.stopNodes(); this.curId = null; void c.suspend(); } }, slow ? 9000 : 900);
  }
  /** Moves inside a composed piece. Generated sessions have no fixed position, so for them this does nothing. */
  seek(sec: number) { if (this.el && Number.isFinite(this.el.duration)) this.el.currentTime = sec % this.el.duration; }
  /** What is playing, as a stream that can be recorded. Call the returned function when done. */
  tap(): { stream: MediaStream; done: () => void } | null {
    if (!this.ac || !this.an) return null; const an = this.an, d = this.ac.createMediaStreamDestination(); an.connect(d);
    return { stream: d.stream, done: () => { try { an.disconnect(d); } catch { /* closed */ } } };
  }
  setVolume(vol: number) { if (this.ac && this.master && this.live) this.master.gain.setTargetAtTime((vol / 100) * 0.9, this.ac.currentTime, 0.1); }
  /** 0.15 idle … ~1.85 loud — drives the visualizer. */
  level() {
    if (!this.an || !this.live) return 0.15;
    const d = new Uint8Array(this.an.frequencyBinCount); this.an.getByteFrequencyData(d);
    let s = 0; for (let i = 0; i < 80; i++) s += d[i];
    return 0.25 + (s / 80 / 255) * 1.6;
  }
  close() { this.live = false; this.stopNodes(); try { void this.ac?.close(); } catch { /* closed */ } this.ac = undefined; }
}
