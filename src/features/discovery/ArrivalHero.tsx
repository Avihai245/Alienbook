"use client";
// The first thing a visitor sees: an arrival. You come in from dark space over the curve of a living world as its
// dawn breaks, and the beings who live here are already gathered on the horizon. Few words; the scene does the work.
// The sequence plays once on load (about three seconds) and is static for reduced motion.
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import type { SpeciesKey } from "@/features/species/species";

// Faces gathered along the horizon: x and y in %, size in px (desktop), depth 0 (far) to 1 (near).
const CROWD: { k: SpeciesKey; x: number; y: number; s: number; d: number }[] = [
  { k: "pleiadian", x: 50, y: 46, s: 112, d: 1 }, { k: "lyran", x: 34, y: 52, s: 92, d: 0.8 }, { k: "sirian", x: 66, y: 52, s: 92, d: 0.8 },
  { k: "arcturian", x: 21, y: 58, s: 74, d: 0.55 }, { k: "anunnaki", x: 79, y: 58, s: 74, d: 0.55 }, { k: "grey", x: 10, y: 64, s: 58, d: 0.35 },
  { k: "andromedan", x: 90, y: 64, s: 58, d: 0.35 }, { k: "hathor", x: 42, y: 62, s: 60, d: 0.4 }, { k: "blue_avian", x: 58, y: 62, s: 60, d: 0.4 },
  { k: "mantis", x: 28, y: 68, s: 46, d: 0.2 }, { k: "reptilian", x: 72, y: 68, s: 46, d: 0.2 },
];

export function ArrivalHero({ signedIn }: { signedIn: boolean }) {
  return (
    <section aria-label="Welcome" className="ab-arrival relative isolate flex min-h-[640px] flex-col overflow-hidden border-b border-ab-line bg-black md:min-h-[720px]">
      {/* deep space, slowly drifting */}
      <div aria-hidden className="ab-arr-stars absolute inset-0" />
      <div aria-hidden className="ab-arr-stars ab-arr-stars-2 absolute inset-0" />
      {/* the world's dawn rising behind its horizon */}
      <div aria-hidden className="ab-arr-dawn absolute left-1/2 top-[56%] h-[120%] w-[170%] rounded-[50%]" />
      {/* the gathered beings */}
      <div aria-hidden className="ab-arr-crowd absolute inset-0">
        {CROWD.map((c, i) => (
          <span key={c.k} className={`ab-arr-face absolute overflow-hidden rounded-full${c.d < 0.4 ? " ab-arr-far" : ""}`}
            style={{ left: `${c.x}%`, top: `${c.y}%`, width: `clamp(${Math.round(c.s * 0.55)}px, ${(c.s / 12).toFixed(1)}vw, ${c.s}px)`, aspectRatio: "1", transform: "translate(-50%,-50%)",
              filter: `blur(${((1 - c.d) * 2.2).toFixed(1)}px) brightness(${(0.55 + c.d * 0.45).toFixed(2)})`, ["--o" as string]: 0.35 + c.d * 0.65,
              boxShadow: `0 0 ${Math.round(20 + c.d * 40)}px rgba(211,248,43,${(0.12 + c.d * 0.25).toFixed(2)})`, animationDelay: `${1.2 + (1 - c.d) * 0.9 + i * 0.05}s, ${i * 0.7}s` } as React.CSSProperties}>
            <LineagePhoto species={c.k} />
          </span>
        ))}
      </div>
      {/* the planet itself, its rim catching the light */}
      <div aria-hidden className="ab-arr-planet absolute left-1/2 top-[72%] h-[200%] w-[230%] rounded-[50%]" />

      <div className="relative z-10 mx-auto mt-auto flex w-full max-w-[680px] flex-col items-center px-6 pb-28 text-center md:pb-16">
        <p className="ab-arr-in text-[12px] font-bold uppercase tracking-[0.4em] text-white/60" style={{ animationDelay: "2.1s" }}>You’ve arrived</p>
        <h2 className="ab-arr-in mt-3 text-[46px] font-black leading-[1] tracking-[-0.04em] text-white sm:text-[68px]" style={{ animationDelay: "2.3s", textShadow: "0 0 50px rgba(211,248,43,0.25)" }}>Welcome home.</h2>
        <p className="ab-arr-in mt-4 max-w-[34ch] text-[17px] leading-7 text-white/75" style={{ animationDelay: "2.6s" }}>They’ve been waiting for you.</p>
        <div className="ab-arr-in mt-7 flex flex-wrap justify-center gap-3" style={{ animationDelay: "2.9s" }}>
          <Link href={signedIn ? "/feed" : "/auth?mode=signup"} className="inline-flex h-12 items-center gap-2 rounded-full bg-ab-accent px-7 text-[16px] font-bold text-ab-onaccent shadow-[0_0_40px_rgba(211,248,43,0.35)] hover:bg-ab-accent-hover">
            {signedIn ? "Go in" : "Come in"}<ArrowRight className="h-4 w-4" strokeWidth={2.5} />
          </Link>
          {!signedIn ? <Link href="/feed" className="inline-flex h-12 items-center rounded-full border border-white/25 px-7 text-[16px] font-bold text-white backdrop-blur hover:bg-white/10">Look around</Link> : null}
        </div>
      </div>
    </section>
  );
}
