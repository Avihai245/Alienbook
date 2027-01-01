"use client";
// Short synthesized sounds for the games. No files and no network: each one is a few oscillators through a soft echo.
// Off or on is remembered on this device. Demo games on cards never make a sound.
type AC = AudioContext;
let ac: AC | null = null, out: GainNode | null = null, end: AudioNode | null = null, tap: MediaStreamAudioDestinationNode | null = null;
const KEY = "ab_game_sound";
let on = true, read = false;

export function soundOn(): boolean {
  if (!read && typeof window !== "undefined") { read = true; try { on = localStorage.getItem(KEY) !== "off"; } catch { /* private mode */ } }
  return on;
}
export function setSound(v: boolean) { read = true; on = v; try { localStorage.setItem(KEY, v ? "on" : "off"); } catch { /* private mode */ } if (v) good(2); }

/** Call from a tap or key press, so the browser lets sound start. */
export function wake() {
  if (!soundOn()) return;
  try {
    if (!ac) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      ac = new C(); out = ac.createGain(); out.gain.value = 0.32;
      const comp = ac.createDynamicsCompressor(), d = ac.createDelay(0.5), fb = ac.createGain(), wet = ac.createGain(), lp = ac.createBiquadFilter();
      d.delayTime.value = 0.17; fb.gain.value = 0.28; wet.gain.value = 0.22; lp.type = "lowpass"; lp.frequency.value = 2600;
      out.connect(comp); out.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(comp); comp.connect(ac.destination); end = comp; tap = null;
    }
    if (ac.state === "suspended") void ac.resume();
  } catch { ac = null; }
}

/** Everything you hear, for a film of the round. Null while sounds are off. */
export function stream(): MediaStream | null {
  if (!soundOn() || !ac || !end) return null;
  try { if (!tap) { tap = ac.createMediaStreamDestination(); end.connect(tap); } return tap.stream; } catch { return null; }
}

function note(f: number, at: number, len: number, vol: number, type: OscillatorType = "sine", to?: number) {
  if (!ac || !out) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03);
}
const ready = () => soundOn() && !!ac && ac.state === "running";
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760];

/** A point. The pitch climbs with the streak. */
export function good(streak = 0) { if (!ready()) return; const f = SCALE[Math.min(SCALE.length - 1, streak)]; note(f, 0, 0.22, 0.5, "triangle"); note(f * 2, 0.02, 0.16, 0.14); }
export function perfect() { if (!ready()) return; note(1046.5, 0, 0.2, 0.4, "triangle"); note(1568, 0.06, 0.3, 0.32, "triangle"); }
export function tick() { if (!ready()) return; note(1500, 0, 0.035, 0.16, "square"); }
export function bad() { if (!ready()) return; note(196, 0, 0.26, 0.6, "sawtooth", 98); note(110, 0, 0.3, 0.6, "sine", 60); }
export function over() { if (!ready()) return; [392, 311.1, 261.6, 196].forEach((f, i) => note(f, i * 0.12, 0.34, 0.36, "triangle")); }
export function win() { if (!ready()) return; [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => note(f, i * 0.085, 0.5, 0.36, "triangle")); }
export function count(last: boolean) { if (!ready()) return; note(last ? 880 : 440, 0, last ? 0.4 : 0.14, 0.4, "triangle"); }
/** A bell for one of a few buttons, so a pattern can be heard as well as seen. */
export function bell(i: number) { if (!ready()) return; const f = [392, 523.25, 659.25, 783.99, 987.77][i % 5]; note(f, 0, 0.7, 0.42); note(f * 2.76, 0, 0.34, 0.09); }
export function beat() { if (!ready()) return; note(120, 0, 0.13, 0.5, "sine", 46); }
