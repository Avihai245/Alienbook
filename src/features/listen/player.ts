"use client";
// The one reader for articles, lessons and documents. It lives outside React, so a piece keeps playing while someone
// moves around the site. Two voices: a studio recording (public.lesson_audio, made once by the narrate Edge Function and
// then shared by everyone) and, when there is none, the best voice the device itself has.
import { useSyncExternalStore } from "react";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase/client";
import { fingerprint, type Part } from "./script";
import { chunksOf, rankVoices } from "./voices";

export type Item = {
  key: string; title: string; /** Where it is from: "The Wire", a course name. */ from: string; href: string; parts: Part[];
  /** public.briefs ref, when the server can record this piece the first time a member asks for it. */
  ref?: string; signedIn?: boolean;
  next?: () => Item | null;
};
type Recording = { url: string; starts: number[]; dur: number };
export type ListenState = {
  item: Item | null; mode: "studio" | "device"; status: "idle" | "loading" | "playing" | "paused";
  part: number; t: number; dur: number; rate: number; follow: boolean; voices: SpeechSynthesisVoice[]; voice: string; note: string; error: string;
  /** Keys that have a studio recording (seconds), or none (0). */
  known: Record<string, number>;
};
export const RATES = [0.85, 1, 1.15, 1.3, 1.5];
const START: ListenState = { item: null, mode: "device", status: "idle", part: 0, t: 0, dur: 0, rate: 1, follow: true, voices: [], voice: "", note: "", error: "", known: {} };
const PACE = 15;                    // characters a second, for the length of a piece read by the device
const WAIT_MS = 90_000;             // how long a first recording may take before the device reads instead

let state = START, ready = false;
let token = 0;                      // every new command ends the ones before it
let el: HTMLAudioElement | null = null;
let rec: Recording | null = null;
let chunks: { p: number; text: string }[] = [], at = 0, before: number[] = [];
let voice: SpeechSynthesisVoice | null = null;
let quietUntil = 0;                 // the studio could not record just now: do not make people wait for it again
let savedAt = 0;
const found = new Map<string, Recording | null>(), asked = new Map<string, Promise<Recording | null>>();
const subs = new Set<() => void>();
const set = (p: Partial<ListenState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function" ? window.speechSynthesis : null);
export const canSpeak = () => !!synth();
export const estimate = (i: Item) => i.parts.reduce((n, p) => n + p.text.length, 0) / PACE;

/** This device's saved speed and voice, read after the first paint so the server's HTML matches. */
export function hydrate() {
  if (ready) return; ready = true;
  const r = Number(read("ab_pod_rate"));
  set({ rate: RATES.includes(r) ? r : 1, follow: read("ab_pod_follow") !== "0" });
  const s = synth(); if (!s) return;
  const load = () => {
    const list = rankVoices(s.getVoices()), saved = read("ab_pod_voice");
    voice = list.find((v) => v.name === saved) ?? list[0] ?? null;
    set({ voices: list, voice: voice?.name ?? "" });
  };
  load(); s.addEventListener?.("voiceschanged", load);
  window.addEventListener("pagehide", () => { keepPlace(); s.cancel(); });
}

// ── studio recordings ──────────────────────────────────────────────────────────────────────────────────────────
type Row = { audio_url: string | null; para_starts: number[] | null; duration_s: number | string | null; text_hash: string };
async function lookup(i: Item): Promise<Recording | null> {
  const { data } = await supabase().from("lesson_audio").select("audio_url,para_starts,duration_s,text_hash").eq("lesson_key", i.key).maybeSingle();
  const row = data as Row | null;
  if (!row?.audio_url || row.para_starts?.length !== i.parts.length || row.text_hash !== (await fingerprint(i.parts))) return null;
  return { url: row.audio_url, starts: row.para_starts, dur: Number(row.duration_s) };
}
/** Is there a recording? Called when a page opens, so that pressing play can start at once. */
export function check(i: Item): Promise<Recording | null> {
  if (!asked.has(i.key)) asked.set(i.key, lookup(i).catch(() => null).then((r) => { learn(i.key, r); return r; }));
  return asked.get(i.key)!;
}
function learn(key: string, r: Recording | null) { found.set(key, r); set({ known: { ...state.known, [key]: r?.dur ?? 0 } }); }

/** Ask the server to record this piece, and wait for it. Someone else may already have asked: then watch for theirs. */
async function record(i: Item, alive: () => boolean): Promise<Recording | null> {
  const until = Date.now() + WAIT_MS;
  const jwt = (await supabase().auth.getSession()).data.session?.access_token;
  if (!jwt || !alive()) return null;
  const res = await fetch(`${env.supabaseUrl}/functions/v1/narrate`, {
    method: "POST", signal: AbortSignal.timeout(WAIT_MS), headers: { Authorization: `Bearer ${jwt}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify({ ref: i.ref }),
  });
  if (!res.ok) { quietUntil = Date.now() + 10 * 60_000; return null; }
  for (;;) {
    const r = await lookup(i);
    if (r) { learn(i.key, r); return r; }
    if (res.status !== 202 || Date.now() > until || !alive()) return null;
    await new Promise((f) => setTimeout(f, 4000));
  }
}

// ── the audio element ──────────────────────────────────────────────────────────────────────────────────────────
/** Half a second of silence. Played inside the tap, it lets the same element play the recording once it is ready. */
function silence(): string {
  const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) b.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); b.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, "data"); b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([b.buffer], { type: "audio/wav" }));
}
function audio(): HTMLAudioElement {
  if (el) return el;
  // In the page, not just in memory: other players notice it start and step aside, as this one does for them.
  const a = document.createElement("audio"); a.hidden = true; a.preload = "auto"; document.body.appendChild(a); el = a;
  const mine = () => !!rec && a.src === rec.url && state.mode === "studio";
  a.addEventListener("timeupdate", () => { if (mine() && state.status !== "idle") { place(a.currentTime); if (Math.abs(a.currentTime - savedAt) > 5) keepPlace(); } });
  a.addEventListener("play", () => { if (mine()) { set({ status: "playing" }); lockScreen(); } });
  a.addEventListener("pause", () => { if (mine() && !a.ended && state.status === "playing") { set({ status: "paused" }); keepPlace(); lockScreen(); } });
  a.addEventListener("ended", () => { if (mine()) finished(); });
  a.addEventListener("error", () => { if (mine()) { const i = state.item!; found.set(i.key, null); rec = null; device(i, state.part, "The recording didn't load, so your device is reading."); } });
  document.addEventListener("play", (e) => { const m = e.target; if (m !== a && m instanceof HTMLMediaElement && !m.muted && m.volume > 0) pause(); }, true);
  return a;
}
function place(t: number) {
  let part = 0;
  if (rec) for (let i = 0; i < rec.starts.length; i++) if (t + 0.05 >= rec.starts[i]) part = i;
  set({ t, part });
}
async function studio(i: Item, r: Recording, from: number) {
  const mine = ++token, a = audio();
  synth()?.cancel(); rec = r;
  set({ item: i, mode: "studio", status: "playing", dur: r.dur, note: "", error: "" }); place(from);
  if (a.src !== r.url) a.src = r.url;
  a.currentTime = from; a.defaultPlaybackRate = a.playbackRate = state.rate; savedAt = from;
  try { await a.play(); }
  catch (e) {
    if (mine !== token || (e as Error).name === "AbortError") return;
    if ((e as Error).name === "NotAllowedError") set({ status: "paused", note: "Ready. Press play." });
  }
}

// ── the device's voice ─────────────────────────────────────────────────────────────────────────────────────────
function device(i: Item, part: number, note = "") {
  el?.pause(); rec = null;
  chunks = chunksOf(i.parts.map((p) => p.text));
  let n = 0; before = chunks.map((c) => { const b = n; n += c.text.length; return b; });
  set({ item: i, mode: "device", dur: n / PACE, note, error: "" });
  speak(Math.max(0, chunks.findIndex((c) => c.p >= part)));
}
function speak(n: number) {
  const s = synth(), mine = ++token;
  if (!s) { set({ status: "idle", error: "This browser can't read aloud. Read along, or open the page in another browser." }); return; }
  if (n >= chunks.length) { s.cancel(); finished(); return; }
  const turn = n > 0 && chunks[n].p !== chunks[n - 1].p;                           // a new paragraph gets a breath
  const heading = state.item?.parts[chunks[n].p]?.kind === "h", go = state.status === "playing" && turn ? (heading ? 650 : 320) : 0;
  at = n; set({ status: "playing", part: chunks[n].p, t: before[n] / PACE });
  if (n % 5 === 0) keepPlace();
  const say = () => {
    if (mine !== token) return;
    const u = new SpeechSynthesisUtterance(chunks[n].text);
    u.rate = state.rate; u.lang = voice?.lang ?? "en-US"; if (voice) u.voice = voice;
    let started = false;
    const fail = () => { token++; s.cancel(); set({ status: "idle", error: state.voices.length > 1 ? "That voice didn't start. Try another one." : "This device couldn't start its voice. Read along instead." }); };
    u.onstart = () => { started = true; };
    u.onend = () => { if (mine === token) speak(n + 1); };
    u.onerror = (e) => { if (mine === token && e.error !== "interrupted" && e.error !== "canceled") fail(); };
    s.speak(u);
    setTimeout(() => { if (mine === token && !started && !s.speaking) fail(); }, 6000);   // accepted, but never spoken
    if (s.paused) s.resume();
  };
  if (s.speaking || s.pending) { s.cancel(); setTimeout(say, 60); } else if (go) setTimeout(say, go); else say();
}

// ── controls ───────────────────────────────────────────────────────────────────────────────────────────────────
/** Play a piece from where it was left, or pause and go on when it is the one already chosen. */
export function toggle(i: Item) { if (state.item?.key === i.key && state.status !== "idle") { if (state.status === "playing") pause(); else resume(); } else void play(i); }
export async function play(i: Item, fresh = false) {
  hydrate(); keepPlace();
  const share = fresh ? 0 : lastPlace(i.key);
  const have = found.get(i.key);
  if (have) return studio(i, have, share * have.dur);
  const part = () => { const goal = share * i.parts.reduce((n, p) => n + p.text.length, 0); let n = 0; const k = i.parts.findIndex((p) => (n += p.text.length) > goal); return Math.max(0, k); };
  const ask = !!i.ref && !!i.signedIn && Date.now() > quietUntil;
  if (have === null && !ask) return device(i, part());
  // Not known yet, or still to be recorded. Both voices are woken inside this tap, while the browser allows it.
  const mine = ++token, alive = () => mine === token;
  rec = null; synth()?.cancel();
  const a = audio(), hush = silence(); a.src = hush; void a.play().catch(() => undefined).finally(() => URL.revokeObjectURL(hush));
  const s = synth(); if (s) { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; s.speak(u); }
  set({ item: i, status: "loading", part: 0, t: 0, dur: 0, note: "", error: "" });
  let r = await check(i);
  if (alive() && !r && ask) { set({ note: "Recording this one in the studio voice. The first time takes up to a minute." }); r = await record(i, alive).catch(() => null); }
  if (!alive()) return;
  if (r) return studio(i, r, share * r.dur);
  device(i, part());
}
export function pause() {
  if (state.status !== "playing") return;
  if (state.mode === "studio") { el?.pause(); return; }
  token++; synth()?.cancel(); set({ status: "paused" }); keepPlace();
}
export function resume() {
  if (state.status !== "paused" || !state.item) return;
  if (state.mode === "studio" && rec) void studio(state.item, rec, state.t); else speak(at);
}
export function stop() { keepPlace(); token++; synth()?.cancel(); el?.pause(); rec = null; set({ item: null, status: "idle", part: 0, t: 0, dur: 0, note: "", error: "" }); lockScreen(); }
/** Leave the wait for a recording and let the device read now. */
export function skipWait() { const i = state.item; if (i && state.status === "loading") device(i, 0); }
export function seek(t: number) {
  if (!state.item || state.status === "loading" || state.status === "idle") return;
  const to = Math.max(0, Math.min(t, state.dur - 0.5));
  if (state.mode === "studio") { if (el) el.currentTime = to; place(to); return; }
  let n = 0; for (let i = 0; i < chunks.length; i++) if (before[i] / PACE <= to) n = i;
  if (n === at && to < state.t) n = Math.max(0, n - 1); else if (n === at && to > state.t) n = Math.min(chunks.length - 1, n + 1);
  if (state.status === "playing") speak(n); else { at = n; set({ part: chunks[n].p, t: before[n] / PACE }); }
}
export function setRate(r: number) { set({ rate: r }); write("ab_pod_rate", String(r)); if (el) el.defaultPlaybackRate = el.playbackRate = r; if (state.mode === "device" && state.status === "playing") speak(at); }
export function setFollow(on: boolean) { set({ follow: on }); write("ab_pod_follow", on ? "1" : "0"); }
export function setVoice(name: string) { voice = state.voices.find((v) => v.name === name) ?? voice; set({ voice: name, error: "" }); write("ab_pod_voice", name); if (state.mode === "device" && state.status === "playing") speak(at); }

function finished() {
  const i = state.item; if (i) savePlace(i.key, 0);
  const next = i?.next?.() ?? null;
  if (next) { void play(next, true); return; }
  token++; rec = null; set({ status: "idle", part: 0, t: 0, note: "" }); lockScreen();
}

// ── where someone stopped ──────────────────────────────────────────────────────────────────────────────────────
const places = (): Record<string, number> => { try { return JSON.parse(read("ab_listen_at") ?? "{}") as Record<string, number>; } catch { return {}; } };
function savePlace(key: string, share: number) {
  const all = Object.entries(places()).filter(([k]) => k !== key).slice(-29);
  if (share > 0.02 && share < 0.97) all.push([key, +share.toFixed(4)]);
  write("ab_listen_at", JSON.stringify(Object.fromEntries(all)));
}
function keepPlace() { if (state.item && state.dur && state.status !== "loading" && state.status !== "idle") { savedAt = state.t; savePlace(state.item.key, state.t / state.dur); } }
export const lastPlace = (key: string) => { const n = Number(places()[key]); return n > 0 && n < 1 ? n : 0; };

function lockScreen() {
  const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined; if (!ms) return;
  const on = (a: MediaSessionAction, f: ((d: MediaSessionActionDetails) => void) | null) => { try { ms.setActionHandler(a, f); } catch { /* not supported */ } };
  const live = !!state.item && state.mode === "studio" && state.status !== "idle";
  if (live && typeof MediaMetadata !== "undefined") ms.metadata = new MediaMetadata({ title: state.item!.title, artist: state.item!.from, album: "Alienbook", artwork: [{ src: "/og.jpg", sizes: "1200x630", type: "image/jpeg" }] });
  if (live) ms.playbackState = state.status === "playing" ? "playing" : "paused";
  on("play", live ? resume : null); on("pause", live ? pause : null); on("stop", live ? stop : null);
  on("seekbackward", live ? () => seek(state.t - 15) : null); on("seekforward", live ? () => seek(state.t + 15) : null);
  on("seekto", live ? (d) => seek(d.seekTime ?? state.t) : null);
}

export const getListen = () => state;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useListen(): ListenState { return useSyncExternalStore(subscribe, getListen, () => START); }
