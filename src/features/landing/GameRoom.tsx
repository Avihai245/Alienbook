"use client";
// The brain games, live on the landing page: the screen plays by itself until the visitor takes over.
// The game engine loads only when this section comes near the screen.
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GAMES, GAME_BY_KEY, formatScore, type GameEntry } from "@/features/extras/games/catalog";

const AbGame = dynamic(() => import("@/features/extras/games/AbGame").then((m) => m.AbGame), { ssr: false, loading: () => <div aria-hidden className="h-full w-full bg-black" /> });
const SHOWN = ["whack_eye", "recall_stars", "echo", "stack_light", "lanes_bowl"].map((k) => GAME_BY_KEY.get(k)).filter((g): g is GameEntry => !!g);

export function GameRoom() {
  const [i, setI] = useState(0), [mine, setMine] = useState(false), [score, setScore] = useState<number | null>(null), [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null), g = SHOWN[i];
  useEffect(() => {
    const el = box.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const show = (n: number) => { setI(n); setMine(false); setScore(null); };
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
      <div className="order-2 lg:order-1">
        <ul className="border-t border-white/15">
          {SHOWN.map((s, n) => (
            <li key={s.key} className="border-b border-white/15">
              <button type="button" aria-pressed={n === i} onClick={() => show(n)} className={`block w-full py-4 text-left transition-opacity ${n === i ? "text-white" : "text-white/60 hover:text-white"}`}>
                <span className="flex items-baseline justify-between gap-4"><span className={`text-[20px] font-bold leading-6 ${n === i ? "text-[#d3f82b]" : ""}`}>{s.name}</span><span className="text-[15px]">{s.cat}</span></span>
                <span className="mt-0.5 block text-[15px] leading-[21px]">{s.desc}</span>
              </button>
            </li>
          ))}
        </ul>
        <Link href="/games" className="mt-5 inline-flex min-h-11 items-center text-[17px] font-bold text-[#d3f82b] hover:text-[#d3f82b] hover:underline">All {GAMES.length} games</Link>
      </div>
      <div ref={box} className="order-1 mx-auto w-full max-w-[560px] lg:order-2">
        <div className="relative aspect-square overflow-hidden rounded-xl border border-white/20 bg-black">
          {near ? <AbGame key={`${g.key}-${mine}`} game={g.key} demo={!mine} label={g.name} onOver={(s) => setScore(s)} /> : null}
          {mine ? null : <div className="absolute inset-x-0 bottom-0 flex justify-center bg-gradient-to-t from-black via-black/60 to-transparent pb-6 pt-24"><button type="button" onClick={() => { setMine(true); setScore(null); }} className="h-14 rounded-full bg-[#d3f82b] px-8 text-[17px] font-bold text-black hover:bg-[#c2e620]">Play {g.name}</button></div>}
        </div>
        <p aria-live="polite" className="mt-3 min-h-6 text-[15px] text-white/70">{!mine ? "" : score === null ? g.help : `You scored ${formatScore(g, score)}. Members keep their scores.`}</p>
      </div>
    </div>
  );
}
