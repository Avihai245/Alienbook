"use client";
// Studio narration (ElevenLabs) for a lesson: plays the pre-rendered MP3 from public.lesson_audio and reports which
// paragraph is being read (from the per-paragraph start times), so the reader can highlight and follow along.
// When a lesson has no studio audio yet, the reader keeps its browser-voice narration.
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { supabase } from "@/lib/supabase/client";

type Row = { audio_url: string; para_starts: number[]; duration_s: number };

export function useStudioAudio(lessonKey: string) {
  const [row, setRow] = useState<Row | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [rate, setRateState] = useState(1);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    let on = true;
    setRow(null); setStarted(false); setPlaying(false); setT(0);
    supabase().from("lesson_audio").select("audio_url, para_starts, duration_s").eq("lesson_key", lessonKey).maybeSingle()
      .then(({ data }) => { if (on && data) setRow({ ...(data as Row), duration_s: Number((data as Row).duration_s) }); });
    return () => { on = false; audio.current?.pause(); };
  }, [lessonKey]);

  useEffect(() => {
    if (!row) return;
    const a = new Audio(row.audio_url);
    a.preload = "metadata";
    a.playbackRate = rate;
    const tick = () => setT(a.currentTime);
    a.addEventListener("timeupdate", tick);
    a.addEventListener("play", () => setPlaying(true));
    a.addEventListener("pause", () => setPlaying(false));
    a.addEventListener("ended", () => { setPlaying(false); setT(0); setStarted(false); });
    audio.current = a;
    return () => { a.pause(); a.removeEventListener("timeupdate", tick); audio.current = null; };
  }, [row]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = useCallback(() => {
    const a = audio.current; if (!a) return;
    if (a.paused) { setStarted(true); void a.play(); } else a.pause();
  }, []);
  const seek = useCallback((s: number) => { const a = audio.current; if (!a) return; a.currentTime = Math.max(0, Math.min(s, (row?.duration_s ?? 1) - 0.2)); setT(a.currentTime); }, [row]);
  const jumpPara = useCallback((i: number) => { if (!row) return; seek(row.para_starts[i] ?? 0); setStarted(true); void audio.current?.play(); }, [row, seek]);
  const setRate = (r: number) => { setRateState(r); if (audio.current) audio.current.playbackRate = r; };

  let para = -1;
  if (row && started) for (let i = 0; i < row.para_starts.length; i++) if (t + 0.05 >= row.para_starts[i]) para = i;
  return { available: !!row, duration: row?.duration_s ?? 0, t, playing, started, para, rate, toggle, seek, jumpPara, setRate };
}
export type StudioAudio = ReturnType<typeof useStudioAudio>;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function StudioPlayer({ s, color, textSize }: { s: StudioAudio; color: string; textSize: React.ReactNode }) {
  const pct = s.duration ? (s.t / s.duration) * 100 : 0;
  return (
    <div className="sticky top-[110px] z-10 mb-8 rounded-2xl border border-ab-line bg-ab-bg/90 p-3 backdrop-blur-xl md:top-[60px]" style={{ boxShadow: s.playing ? `0 0 32px ${color}33` : undefined }}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={s.toggle} aria-label={s.playing ? "Pause narration" : "Play narration"}
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-black transition-transform active:scale-95" style={{ background: color }}>
          {s.playing ? <span aria-hidden className="absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 0 ${color}`, animation: "ab-pulse-ring 1.8s ease-out infinite", border: `2px solid ${color}` }} /> : null}
          {s.playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[14px] font-bold text-ab-text">Studio narration</p>
            <p className="shrink-0 font-mono text-[12px] tabular-nums text-ab-muted">{fmt(s.t)} / {fmt(s.duration)}</p>
          </div>
          {/* Seek bar with a soft "waveform" of bars that fill as the lesson plays. */}
          <div className="relative mt-1.5 h-6 cursor-pointer" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); s.seek(((e.clientX - r.left) / r.width) * s.duration); }}>
            <div aria-hidden className="absolute inset-0 flex items-center gap-[2px]">
              {Array.from({ length: 60 }, (_, i) => {
                const h = 30 + 60 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
                return <span key={i} className="flex-1 rounded-full transition-colors" style={{ height: `${h}%`, background: (i / 60) * 100 < pct ? color : "var(--ab-line2)" }} />;
              })}
            </div>
            <input type="range" min={0} max={Math.max(1, s.duration)} step={0.1} value={s.t} onChange={(e) => s.seek(Number(e.target.value))} aria-label="Seek narration" className="absolute inset-0 w-full cursor-pointer opacity-0" />
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => s.seek(s.t - 15)} aria-label="Back 15 seconds" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><RotateCcw className="h-4 w-4" /></button>
          <button type="button" onClick={() => s.seek(s.t + 15)} aria-label="Forward 15 seconds" className="flex h-8 w-8 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><RotateCw className="h-4 w-4" /></button>
          {[0.85, 1, 1.15, 1.3].map((r) => (
            <button key={r} type="button" onClick={() => s.setRate(r)} aria-pressed={s.rate === r} className={`h-7 rounded-full px-2.5 text-[12px] font-bold ${s.rate === r ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>{r}×</button>
          ))}
        </div>
        {textSize}
      </div>
    </div>
  );
}
