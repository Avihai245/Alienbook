"use client";
// Breath & Sound, playable on the landing page: five of its sessions, made live in the browser by the same engine.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { SoundEngine, TRACKS, type Track } from "@/features/creative/sound-engine";
import { Cymatics, type Figure } from "@/features/brand/Cymatics";

const PICKS: { id: string; figure: Figure; color: string }[] = [
  { id: "852", figure: { petals: 8, rings: 3, twist: 4 }, color: "#b79bff" },
  { id: "ocean", figure: { petals: 6, rings: 2, twist: 3 }, color: "#5cc8ff" },
  { id: "focus", figure: { petals: 12, rings: 4, twist: 3 }, color: "#d3f82b" },
  { id: "starsleep", figure: { petals: 5, rings: 2, twist: 2 }, color: "#8fa8ff" },
  { id: "pleia", figure: { petals: 16, rings: 5, twist: 5 }, color: "#5ef0d0" },
];
const SHOWN = PICKS.map((p) => ({ ...p, track: TRACKS.find((t) => t.id === p.id) })).filter((p): p is typeof p & { track: Track } => !!p.track);

export function SoundRoom() {
  const eng = useRef<SoundEngine | null>(null);
  const [i, setI] = useState(0), [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false);
  const cur = SHOWN[i];
  useEffect(() => () => { eng.current?.close(); eng.current = null; }, []);
  const level = useCallback(() => eng.current?.level() ?? 0.2, []);
  const tap = (n: number) => {
    try {
      if (playing && n === i) { eng.current?.pause(); setPlaying(false); return; }
      eng.current ??= new SoundEngine();
      eng.current.play(SHOWN[n].track, 65); setI(n); setPlaying(true); setFailed(false);
    } catch { setPlaying(false); setFailed(true); }
  };
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      <div className="relative mx-auto aspect-square w-full max-w-[560px]">
        <Cymatics figure={cur.figure} color={cur.color} playing={playing} level={level} />
      </div>
      <div>
        <ul className="border-t border-white/15">
          {SHOWN.map((p, n) => {
            const on = playing && n === i;
            return (
              <li key={p.id} className="border-b border-white/15">
                <button type="button" onClick={() => tap(n)} aria-pressed={on} className="group flex w-full items-center gap-4 py-4 text-left text-white">
                  <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 transition-colors" style={{ borderColor: p.color, background: on ? p.color : "transparent", color: on ? "#000" : p.color }}>{on ? <Pause className="h-5 w-5" strokeWidth={2.5} /> : <Play className="ml-0.5 h-5 w-5" strokeWidth={2.5} />}</span>
                  <span className="min-w-0"><span className="block text-[20px] font-bold leading-6 group-hover:underline">{p.track.title}</span><span className="mt-0.5 block text-[15px] text-white/70">{p.track.desc}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="mt-4 text-[15px] text-white/65">{failed ? "Audio couldn't start in this browser." : "Best with headphones."}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6"><Link href="/my-sound" className="inline-flex min-h-11 items-center text-[17px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline">Hear the sound of your name</Link><Link href="/sound" className="inline-flex min-h-11 items-center text-[17px] font-bold text-white hover:text-white hover:underline">All {TRACKS.length} sounds</Link></div>
      </div>
    </div>
  );
}
