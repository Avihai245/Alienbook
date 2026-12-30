"use client";
// The microphone and the speaker. Recording stops by itself after a short silence, so a conversation needs no hands.
import { speech } from "./api";

export const canListen = () => typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export type Recording = { /** resolves with the sound, or null when nothing was said or it was cancelled */ result: Promise<Blob | null>; stop: () => void; cancel: () => void };

const MAX_MS = 60_000, SILENCE_MS = 1300, WAIT_MS = 12_000, MIN_VOICE_MS = 250;

/** `level` (0 to 1) is called about 20 times a second, for the picture on the screen. */
export async function record(o: { autoStop: boolean; level?: (n: number) => void }): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  const mr = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32_000 });
  const parts: Blob[] = [];
  const ac = new AudioContext(), an = ac.createAnalyser();
  void ac.resume().catch(() => {});
  an.fftSize = 1024;
  ac.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  const t0 = Date.now();
  let floor = 0.01, voiced = 0, lastVoice = 0, cancelled = false, heard = false;
  const tick = setInterval(() => {
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (const b of buf) sum += ((b - 128) / 128) ** 2;
    const rms = Math.sqrt(sum / buf.length), now = Date.now();
    const loud = rms > Math.max(0.018, floor * 2.6);
    if (!loud) floor = floor * 0.95 + rms * 0.05;               // follows the noise of the room
    if (loud) { voiced += 50; lastVoice = now; if (voiced >= MIN_VOICE_MS) heard = true; }
    o.level?.(Math.min(1, rms * 7));
    if (now - t0 > MAX_MS || (o.autoStop && ((heard && now - lastVoice > SILENCE_MS) || (!heard && now - t0 > WAIT_MS)))) stop();
  }, 50);
  const stop = () => { if (mr.state !== "inactive") mr.stop(); };
  const result = new Promise<Blob | null>((res) => {
    mr.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    mr.onstop = () => {
      clearInterval(tick); o.level?.(0);
      stream.getTracks().forEach((t) => t.stop()); void ac.close().catch(() => {});
      res(cancelled || !heard ? null : new Blob(parts, { type: (mr.mimeType || "audio/webm").split(";")[0] }));
    };
  });
  mr.start(500);
  return { result, stop, cancel: () => { cancelled = true; stop(); } };
}

let el: HTMLAudioElement | null = null;
let stopNow: (() => void) | null = null;
/** Playing a moment of silence inside a tap lets the same element play the answer later (iPhone rule). */
export function unlockSpeaker() {
  el ??= new Audio();
  const n = 800, v = new DataView(new ArrayBuffer(44 + n)), put = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, "RIFF"); v.setUint32(4, 36 + n, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  const url = URL.createObjectURL(new Blob([v.buffer], { type: "audio/wav" }));
  el.src = url; void el.play().catch(() => {}).finally(() => URL.revokeObjectURL(url));
}
export function hush() { stopNow?.(); stopNow = null; }

/** Reads one of Ali's answers aloud and resolves when it ends or is stopped. */
export async function say(id: string | null, text: string): Promise<void> {
  hush();
  const ctl = new AbortController();
  let stopped = false;
  stopNow = () => { stopped = true; ctl.abort(); };
  let sound: Blob | null = null;
  try { sound = id ? await speech(id, ctl.signal) : null; } catch { return; }
  if (stopped) return;
  if (sound) {
    const url = URL.createObjectURL(sound), a = (el ??= new Audio());
    const ok = await new Promise<boolean>((res) => {
      stopNow = () => { stopped = true; a.pause(); res(true); };
      a.onended = () => res(true); a.onerror = () => res(false);
      a.src = url; a.play().catch(() => res(false));
    });
    a.onended = a.onerror = null; URL.revokeObjectURL(url);
    if (ok || stopped) return;
  }
  if (!("speechSynthesis" in window)) return;
  const plain = text.replace(/\[\[c\d+\]\]/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/https?:\/\/\S+/g, "").replace(/[*_#`✦]/g, "").trim().slice(0, 1200);
  if (!plain) return;
  await new Promise<void>((res) => {
    const u = new SpeechSynthesisUtterance(plain);
    u.lang = /[\u0590-\u05FF]/.test(plain) ? "he-IL" : /[\u0600-\u06FF]/.test(plain) ? "ar" : /[\u0400-\u04FF]/.test(plain) ? "ru-RU" : navigator.language || "en-US";
    u.onend = u.onerror = () => res();
    stopNow = () => { speechSynthesis.cancel(); res(); };
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  });
}
