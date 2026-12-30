"use client";
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { blobOf } from "./media";

const BARS = 36;
const SPEEDS = [1, 1.5, 2] as const;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
let playing: HTMLAudioElement | null = null; // one voice at a time
let speed = 0;

/** Loudness of the recording in BARS steps, 0..1. Decoded on this device from the decrypted audio. */
async function peaksOf(url: string): Promise<number[] | null> {
  try {
    const blob = blobOf(url);
    if (!blob) return null;
    const buf = await blob.arrayBuffer();
    const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(buf);
    const d = audio.getChannelData(0), step = Math.max(1, Math.floor(d.length / BARS));
    const out = Array.from({ length: BARS }, (_, i) => { let max = 0; for (let k = i * step; k < Math.min(d.length, (i + 1) * step); k += 8) max = Math.max(max, Math.abs(d[k])); return max; });
    const top = Math.max(...out, 0.01);
    return out.map((v) => v / top);
  } catch { return null; }
}

export function VoicePlayer({ url, dur }: { url: string; dur?: number }) {
  const el = useRef<HTMLAudioElement>(null);
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [len, setLen] = useState(dur && dur > 0 ? dur : 0);
  const [peaks, setPeaks] = useState<number[] | null>(null);
  const [rate, setRate] = useState(speed);

  useEffect(() => { let alive = true; void peaksOf(url).then((p) => { if (alive) setPeaks(p); }); return () => { alive = false; }; }, [url]);
  useEffect(() => { const a = el.current; return () => { if (playing === a) playing = null; a?.pause(); }; }, []);
  // Smooth progress while playing.
  useEffect(() => {
    if (!on) return;
    let f = requestAnimationFrame(function tick() { if (el.current) setAt(el.current.currentTime); f = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(f);
  }, [on]);

  const toggle = () => {
    const a = el.current; if (!a) return;
    if (!a.paused) { a.pause(); return; }
    if (playing && playing !== a) playing.pause();
    playing = a;
    setRate(speed); a.playbackRate = SPEEDS[speed];
    void a.play().catch(() => setOn(false));
  };
  const cycle = () => { speed = (rate + 1) % SPEEDS.length; setRate(speed); if (el.current) el.current.playbackRate = SPEEDS[speed]; };
  const seek = (v: number) => { if (el.current) { el.current.currentTime = v; setAt(v); } };
  const total = len || 1, done = Math.min(1, at / total);

  return (
    <div role="group" aria-label={`Voice message, ${clock(len)}`} className="mb-1 flex w-[250px] max-w-full items-center gap-2.5" data-testid="voice">
      <audio ref={el} src={url} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setAt(0); }}
        onLoadedMetadata={(e) => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setLen(d); }} />
      <button type="button" onClick={toggle} aria-label={on ? "Pause" : "Play voice message"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-current/15">
        {on ? <Pause className="h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 h-[18px] w-[18px]" fill="currentColor" strokeWidth={0} />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="relative flex h-7 items-center gap-[2px]">
          {Array.from({ length: BARS }, (_, i) => (
            <span key={i} aria-hidden className="min-w-0 flex-1 rounded-full bg-current" style={{ height: `${Math.max(12, (peaks?.[i] ?? 0.3) * 100)}%`, opacity: i / BARS < done ? 1 : 0.35 }} />
          ))}
          <input type="range" min={0} max={total} step={0.1} value={Math.min(at, total)} onChange={(e) => seek(Number(e.target.value))} aria-label="Position"
            className="absolute inset-0 w-full cursor-pointer opacity-0" />
        </div>
        <div className="mt-0.5 flex items-center justify-between text-[12px] tabular-nums opacity-75"><span>{clock(on || at ? at : len)}</span>
          <button type="button" onClick={cycle} aria-label={`Speed ${SPEEDS[rate]}×`} className="min-w-8 rounded-full bg-current/15 px-1.5 text-[11px] font-bold leading-[18px]">{SPEEDS[rate]}×</button></div>
      </div>
    </div>
  );
}
