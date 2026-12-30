"use client";
// The picture and the card of a game. The picture says what the game is; with a mouse, the card plays itself on hover.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { Play, Trophy } from "lucide-react";
import { formatScore, type GameEntry } from "./catalog";
import { HOW, SKILLS, coverSrc } from "./howto";

const DemoGame = dynamic(() => import("./AbGame").then((m) => m.AbGame), { ssr: false, loading: () => null });

export function GameArt({ game, cat, eager, className = "" }: { game: string; cat: string; eager?: boolean; className?: string }) {
  return <img src={coverSrc(game)} alt="" width={640} height={640} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} style={{ backgroundColor: SKILLS[cat]?.color }} className={`h-full w-full object-cover ${className}`} />;
}

export function GameCard({ g, best, showSkill, onPlay, className = "" }: { g: GameEntry; best?: number; showSkill?: boolean; onPlay: (k: string) => void; className?: string }) {
  const [live, setLive] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => { if (t.current) clearTimeout(t.current); t.current = null; setLive(false); };
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  const start = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || g.kind !== "arcade" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    t.current = setTimeout(() => setLive(true), 260);
  };
  return (
    <button onClick={() => onPlay(g.key)} onPointerEnter={start} onPointerLeave={stop} className={`ab-card group block min-w-0 text-left ${className}`}>
      <span className="ab-card-art relative block aspect-square overflow-hidden rounded-2xl" style={{ background: SKILLS[g.cat]?.color }}>
        <GameArt game={g.key} cat={g.cat} className="transition-transform duration-500 ease-out group-hover:scale-[1.06]" />
        {live ? <span aria-hidden className="ab-in absolute inset-0 bg-black"><DemoGame game={g.key} demo /></span> : null}
        {best != null ? <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-[12px] font-bold leading-none text-white"><Trophy className="h-3 w-3 text-[#d3f82b]" strokeWidth={2.5} /><span className="sr-only">Your best: </span>{formatScore(g, best)}</span> : null}
        <span aria-hidden className="absolute bottom-2 right-2 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-lg transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"><Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={0} /></span>
      </span>
      {showSkill ? <span className="mt-2 flex items-center gap-1.5 text-[12px] font-bold text-ab-muted"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: SKILLS[g.cat]?.color }} />{g.cat}</span> : null}
      <span className={`${showSkill ? "mt-0.5" : "mt-2"} block text-[15px] font-extrabold leading-[19px] text-ab-text [text-wrap:balance]`}>{g.name}</span>
      <span className="mt-0.5 block text-[13px] leading-[17px] text-ab-muted">{HOW[g.key]?.line}</span>
    </button>
  );
}
