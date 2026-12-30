"use client";
// The one sound player for the whole site. It lives outside React, so a session keeps playing while someone reads,
// posts or moves between pages. /sound and the small dock both read and drive this store.
import { useSyncExternalStore } from "react";
import { logPractice, startPractice, PRACTICE_SECONDS } from "@/features/learn/learning";
import { SoundEngine, TRACKS, trackColor, type Layer, type Track } from "./sound-engine";
import type { SceneKey } from "./scenes";
import { getListen, pause as pauseReading, stop as stopReading, subscribe as subscribeReading } from "@/features/listen/player";

export type PlayerState = {
  cur: Track | null; playing: boolean; queue: Track[]; elapsed: number; vol: number; shuffle: boolean; repeat: boolean;
  /** Session length in minutes (0 = open ended) and when it ends. */
  minutes: number; endsAt: number; layers: Record<Layer, number>; recent: string[]; liked: string[]; error: string;
  /** The full player, the picture filling the screen, and a picture picked by hand for this track. */
  open: boolean; watch: boolean; scene: SceneKey | null;
};
const START: PlayerState = {
  cur: null, playing: false, queue: TRACKS, elapsed: 0, vol: 70, shuffle: false, repeat: false,
  minutes: 0, endsAt: 0, layers: { rain: 0, waves: 0, wind: 0 }, recent: [], liked: [], error: "", open: false, watch: false, scene: null,
};
export const SESSION_LENGTHS = [0, 3, 5, 10, 20, 30, 60];

const SLACK = 3; // the server starts its clock a moment after ours, so wait a little past the mark
const until = (minutes: number) => Date.now() + minutes * 60000 + (SLACK + 1) * 1000;

let state = START, hydrated = false;
let eng: SoundEngine | null = null;
let clock: ReturnType<typeof setInterval> | undefined;
let last = 0;                                   // when the clock last ticked
let left = 0;                                   // milliseconds of the session left while paused
let keep: HTMLAudioElement | null = null;       // silent element: gives the lock screen something to control
let practice: { id: Promise<string | null>; heard: number; sent: number } | null = null;
const subs = new Set<() => void>();
const set = (p: Partial<PlayerState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

function read<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }

/** Read this device's saved volume, layers, likes and recents (after the first paint, so the server HTML matches). */
export function hydratePlayer() {
  if (hydrated) return; hydrated = true;
  set({ vol: read("ab_sound_vol", 70), liked: read("ab_sound_liked", []), recent: read("ab_sound_recent", []), layers: { ...START.layers, ...read("ab_sound_layers", {}) } });
}

/** Ten seconds of silence as a WAV. Browsers only show lock-screen controls, and iOS only keeps a page's sound
 *  alive behind the lock, when a media element is playing. */
function silence(): string {
  const n = 8000 * 10, b = new DataView(new ArrayBuffer(44 + n)), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); b.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, "data"); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b.buffer], { type: "audio/wav" }));
}

const isReading = () => { const s = getListen().status; return s === "playing" || s === "loading"; };

function engine(): SoundEngine {
  if (eng) return eng;
  eng = new SoundEngine();
  eng.onInterrupt = (running) => { if (!running && state.playing) halt(); }; // a call or another app took the sound
  eng.onerror = () => { close(); set({ error: "This piece didn't load. Check your connection and try again." }); };
  try { (navigator as unknown as { audioSession?: { type: string } }).audioSession!.type = "playback"; } catch { /* Safari only: play with the ringer off */ }
  // Someone starts a video or a voice note with sound: the music steps aside.
  const aside = (e: Event) => { const m = e.target; if (m instanceof HTMLMediaElement && m !== keep && !m.muted && m.volume > 0 && !m.paused && state.playing) pause(); };
  document.addEventListener("play", aside, true); document.addEventListener("volumechange", aside, true);
  window.addEventListener("pagehide", report);
  // Reading aloud and music take turns. Only the moment reading starts counts: a reader that is stopping still reports itself.
  let reading = isReading();
  subscribeReading(() => {
    const now = isReading();
    if (now && !reading) pause();
    else if (!now && reading) setTimeout(() => { if (state.playing) lockScreen(); }, 0); // it sets the lock screen when it pauses
    reading = now;
  });
  return eng;
}

function lockScreen() {
  const ms = navigator.mediaSession; if (!ms) return;
  if (state.cur && typeof MediaMetadata !== "undefined") {
    const art = cover(trackColor(state.cur));
    ms.metadata = new MediaMetadata({ title: state.cur.title, artist: "Alienbook", album: "Breath & Sound", artwork: art ? [{ src: art, sizes: "512x512", type: "image/png" }] : [] });
  }
  if (state.playing) {
    const on = (a: MediaSessionAction, f: (() => void) | null) => { try { ms.setActionHandler(a, f); } catch { /* not supported */ } };
    on("play", resume); on("pause", pause); on("stop", close); on("nexttrack", () => step(1)); on("previoustrack", () => step(-1));
    on("seekbackward", null); on("seekforward", null); on("seekto", null); // the reader's
  }
  ms.playbackState = state.playing ? "playing" : state.cur ? "paused" : "none";
}
const covers = new Map<string, string>();
function cover(color: string): string {
  if (covers.has(color)) return covers.get(color)!;
  const c = document.createElement("canvas"); c.width = c.height = 512; const x = c.getContext("2d"); if (!x) return "";
  x.fillStyle = "#07060d"; x.fillRect(0, 0, 512, 512);
  const g = x.createRadialGradient(256, 256, 0, 256, 256, 250); g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
  x.strokeStyle = "rgba(255,255,255,.35)"; for (let r = 40; r < 250; r += 30) { x.beginPath(); x.arc(256, 256, r, 0, Math.PI * 2); x.stroke(); }
  const url = c.toDataURL("image/png"); covers.set(color, url); return url;
}

/** Tell the server how long this session has really been heard. */
function report() {
  const p = practice; if (!p || p.heard < PRACTICE_SECONDS.listen + SLACK || p.heard - p.sent < 30) return;
  const secs = p.heard; p.sent = secs;
  void p.id.then((id) => { if (id) void logPractice(id, "listen", secs); });
}

function tick() {
  const now = Date.now(), dt = Math.min(5, Math.max(0, (now - last) / 1000)); last = now; // a laptop that slept did not listen
  if (practice) { practice.heard += dt; if (practice.sent === 0 || practice.heard - practice.sent >= 120) report(); }
  if (state.endsAt && now >= state.endsAt) {
    const sleepy = state.cur?.cat === "sleep";
    if (!sleepy) eng?.bell();
    set({ playing: false, endsAt: 0, minutes: 0 }); stopClock(); report(); practice = null;
    setTimeout(() => { if (!state.playing) { eng?.stop(true); keep?.pause(); lockScreen(); } }, sleepy ? 0 : 2500);
    return;
  }
  const t = state.cur; if (!t) return;
  if (state.elapsed + dt >= t.dur && !state.endsAt) { if (state.repeat) { eng?.seek(0); set({ elapsed: 0 }); } else step(1); return; }
  set({ elapsed: Math.min(t.dur, state.elapsed + dt) });
}
function startClock() { clearInterval(clock); last = Date.now(); clock = setInterval(tick, 1000); }
function stopClock() { clearInterval(clock); clock = undefined; }

function start(t: Track, queue: Track[], elapsed: number) {
  if (getListen().status === "loading") stopReading(); else pauseReading();
  const recent = [t.id, ...state.recent.filter((x) => x !== t.id)].slice(0, 8);
  try {
    const e = engine(); e.play(t, state.vol);
    (Object.keys(state.layers) as Layer[]).forEach((k) => e.setLayer(k, state.layers[k]));
    if (!keep) { keep = new Audio(silence()); keep.loop = true; }
    void keep.play().catch(() => undefined);
  } catch { set({ error: "Audio couldn't start in this browser." }); return; }
  if (!practice) practice = { id: startPractice("listen", t.id), heard: 0, sent: 0 };
  set({ scene: state.cur?.id === t.id ? state.scene : null, cur: t, playing: true, queue, elapsed, recent, error: "", endsAt: state.minutes ? state.endsAt || (left ? Date.now() + left : until(state.minutes)) : 0 });
  left = 0; save("ab_sound_recent", recent); startClock(); lockScreen();
}
function halt() {
  if (!state.playing) return;
  left = state.endsAt ? Math.max(1000, state.endsAt - Date.now()) : 0;
  stopClock(); report(); set({ playing: false, endsAt: 0 }); keep?.pause(); lockScreen();
}

export function pause() { if (!state.playing) return; halt(); eng?.pause(); }
export function resume() { if (state.cur && !state.playing) start(state.cur, state.queue, state.elapsed >= state.cur.dur - 1 ? 0 : state.elapsed); }
export function toggle() { if (state.playing) pause(); else resume(); }
/** Play a track, or pause and resume it when it is the one already chosen. */
export function play(t: Track, queue?: Track[]) {
  if (state.cur?.id === t.id) { if (queue) set({ queue }); toggle(); return; }
  start(t, queue ?? TRACKS.filter((x) => x.cat === t.cat), 0);
}
export function step(d: number) {
  const q = state.queue.length ? state.queue : TRACKS, i = q.findIndex((x) => x.id === state.cur?.id);
  const others = q.filter((x) => x.id !== state.cur?.id);
  const t = state.shuffle && d > 0 && others.length ? others[Math.floor(Math.random() * others.length)] : q[(i + d + q.length) % q.length];
  if (t) start(t, q, 0);
}
/** Stop and put the player away. */
export function close() { const was = state.playing; halt(); if (was || state.cur) eng?.stop(); practice = null; left = 0; set({ cur: null, elapsed: 0, minutes: 0, endsAt: 0, open: false, watch: false }); lockScreen(); }
export function seek(s: number) { if (!state.cur) return; const at = Math.max(0, Math.min(state.cur.dur - 1, s)); eng?.seek(at); set({ elapsed: at }); }
export function setOpen(open: boolean) { set({ open }); }
export function setWatch(watch: boolean) { set({ watch }); }
export function setScene(scene: SceneKey | null) { set({ scene }); }
export function setVolume(v: number) { set({ vol: v }); save("ab_sound_vol", v); eng?.setVolume(v); }
export function setLayer(k: Layer, v: number) { const layers = { ...state.layers, [k]: v }; set({ layers }); save("ab_sound_layers", layers); eng?.setLayer(k, v); }
export function setMinutes(m: number) { left = 0; set({ minutes: m, endsAt: m && state.playing ? until(m) : 0 }); }
export function toggleShuffle() { set({ shuffle: !state.shuffle }); }
export function toggleRepeat() { set({ repeat: !state.repeat }); }
export function toggleLike() { const id = state.cur?.id; if (!id) return; const liked = state.liked.includes(id) ? state.liked.filter((x) => x !== id) : [id, ...state.liked]; set({ liked }); save("ab_sound_liked", liked); }
export const level = () => eng?.level() ?? 0.2;
export const breath = () => (state.playing ? eng?.breathNow() ?? null : null);

export const getPlayer = () => state;
export const subscribePlayer = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function usePlayer(): PlayerState { return useSyncExternalStore(subscribePlayer, getPlayer, () => START); }
