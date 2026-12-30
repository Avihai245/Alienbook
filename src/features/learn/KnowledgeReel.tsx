"use client";
// A knowledge reel in Beams: a full-screen card with the story's key points.
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { hrefFor } from "./learning";
import { KIND_LABEL, type Knowledge } from "./knowledge";

const BG = [["#0b1026", "#4f46e5"], ["#03121f", "#0891b2"], ["#1a0b3d", "#7c3aed"], ["#0d1f12", "#059669"], ["#1c1206", "#d97706"]];

export function KnowledgeReel({ k, active }: { k: Knowledge; active: boolean }) {
  const h = [...k.ref].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const [a, b] = BG[h % BG.length];
  return (
    <section data-bid={`k:${k.ref}`} aria-label={`Knowledge: ${k.title}`} className="relative flex h-full w-full snap-start snap-always items-center justify-center">
      <div className="relative h-full w-full max-w-[470px] overflow-hidden md:h-[calc(100%-24px)] md:rounded-2xl" style={{ background: `radial-gradient(120% 80% at 20% 10%, ${b}55, transparent 60%), linear-gradient(160deg, ${a}, #000)` }}>
        <div className="absolute inset-0 overflow-y-auto px-5 pb-20 pt-16 text-white [scrollbar-width:none]">
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.2em] text-[#d3f82b]"><Sparkles className="h-3.5 w-3.5" />{KIND_LABEL[k.kind] ?? "Alienbook"} · 60-second read</p>
          <h2 className="mt-3 text-[26px] font-black leading-8 [text-wrap:balance]">{k.title}</h2>
          {k.key_points?.length ? (
            <ul className="mt-5 space-y-4">
              {k.key_points.slice(0, 4).map((p, i) => (
                <li key={i} className="flex gap-3 text-[17px] leading-6 text-white/95" style={active ? { animation: `fadeUp .5s ease-out ${0.2 + i * 0.35}s both` } : undefined}>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-[12px] font-bold">{i + 1}</span>{p}
                </li>
              ))}
            </ul>
          ) : null}
          <Link href={hrefFor(k.ref)} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-[#d3f82b] px-5 text-[15px] font-bold text-black">Read the full story<ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </section>
  );
}
