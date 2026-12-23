"use client";
// "The Gathering": real beings drifting across a cosmic stage on Explore. Every figure is an actual profile
// (portrait or species avatar), demo beings carry the Demo label, and each one links to its profile.
// Each lane is a full-width track, so figures cross the column whatever its width.
// Positions and paths are derived from the being's id, so nothing is random between renders.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { suggestBeings } from "@/lib/api";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import type { Profile } from "@/lib/types";
import { GuideBadge } from "@/components/ui/GuideBadge";

function seed(id: string, salt: number) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

export function BeingsStage() {
  const [beings, setBeings] = useState<Profile[] | null>(null);
  useEffect(() => { suggestBeings(24).then(setBeings).catch(() => setBeings([])); }, []);

  const figures = useMemo(() => (beings ?? []).slice(0, 18).map((b, i) => {
    const lane = i % 3; // three depth lanes: far, middle, near
    const size = [52, 66, 84][lane];
    return {
      b, size, lane,
      top: [14, 40, 64][lane] + seed(b.id, 1) * 10,
      duration: 38 + seed(b.id, 2) * 34 - lane * 6,
      delay: -seed(b.id, 3) * 60,
      reverse: seed(b.id, 4) > 0.5,
      bob: 2.4 + seed(b.id, 5) * 1.6,
      species: SPECIES[speciesKeyFromName(b.species)],
    };
  }), [beings]);

  if (beings !== null && beings.length === 0) return null;

  return (
    <section aria-labelledby="gathering-h" className="relative overflow-hidden border-b border-ab-line" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(211,248,43,0.14), transparent 60%), linear-gradient(#05060a, #0a0b14)" }}>
      <style>{`
        @keyframes ab-walk { from { transform: translateX(-140px); } to { transform: translateX(100%); } }
        @keyframes ab-walk-r { from { transform: translateX(100%); } to { transform: translateX(-140px); } }
        @keyframes ab-bob { 0%,100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-8px) rotate(2deg); } }
        @media (prefers-reduced-motion: reduce) { .ab-walker, .ab-bobber { animation: none !important; } }
      `}</style>
      <div className="relative z-10 px-5 pt-10 sm:px-8">
        <p className="text-[12px] font-bold uppercase tracking-[0.25em] text-ab-accent">The Gathering</p>
        <h2 id="gathering-h" className="mt-1 text-[28px] font-extrabold leading-8 tracking-[-0.02em] text-white">People moving through Alienbook</h2>
        <p className="mt-1.5 max-w-[520px] text-[15px] text-white/65">Every figure is a real profile in their lineage form. Tap one to meet them.</p>
      </div>
      <div className="relative h-[340px] sm:h-[380px]">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-40" style={{ backgroundImage: "linear-gradient(rgba(211,248,43,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(211,248,43,0.3) 1px, transparent 1px)", backgroundSize: "48px 48px", transform: "perspective(420px) rotateX(64deg)", transformOrigin: "bottom", maskImage: "linear-gradient(to top, #000, transparent)", WebkitMaskImage: "linear-gradient(to top, #000, transparent)" }} />
        {beings === null ? (
          <div className="absolute inset-0 flex items-center justify-center gap-6">{[0, 1, 2, 3].map((i) => <div key={i} className="ab-skeleton h-16 w-16 rounded-full" />)}</div>
        ) : (
          <ul className="absolute inset-0">
            {figures.map((f) => (
              <li key={f.b.id} className="ab-walker pointer-events-none absolute left-0 w-full" style={{ top: `${f.top}%`, zIndex: f.lane + 1, animation: `${f.reverse ? "ab-walk-r" : "ab-walk"} ${f.duration}s linear ${f.delay}s infinite` }}>
                <Link href={`/profile/${f.b.handle}`} className="group pointer-events-auto inline-flex flex-col items-center focus:outline-none" aria-label={`${f.b.display_name}, ${f.species.name}${f.b.is_demo ? ", demo profile" : ""}`}>
                  <span className="ab-bobber block" style={{ animation: `ab-bob ${f.bob}s ease-in-out infinite` }}>
                    <span className="block overflow-hidden rounded-full border-2 bg-black transition-transform group-hover:scale-110 group-focus-visible:scale-110"
                      style={{ width: f.size, height: f.size, borderColor: f.species.badgeColor, boxShadow: `0 0 ${f.size / 2}px ${f.species.badgeColor}66`, opacity: [0.7, 0.88, 1][f.lane] }}>
                      <BeingAvatar being={f.b} size={f.lane === 2 ? "lg" : "sm"} />
                    </span>
                  </span>
                  <span className="mt-1.5 max-w-[140px] truncate rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    {f.species.emoji} {f.b.display_name}{f.b.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
