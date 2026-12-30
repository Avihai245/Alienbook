"use client";
// Three real entries from the Record, first as any feed would show them (all alike), then with the light on: each takes
// the colour of what it rests on. Nothing to answer; it switches itself on once, and the visitor can switch it back.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { timelineSlug } from "@/features/briefs/slug";
import { TIMELINE } from "@/features/atlas/timeline";
import { eventDate } from "@/features/atlas/format";
import { LIGHT } from "@/features/atlas/galaxy";
import type { Ledger, TimelineEvent } from "@/features/atlas/types";

const PICKS = ["1947-09-23", "1966-04-06", "1897-04-19"];
const ENTRIES = PICKS.map((d) => TIMELINE.find((e) => e.date === d)).filter((e): e is TimelineEvent => !!e);
const PLAIN: Partial<Record<Ledger, string>> = { documented: "Official record", testimony: "Witness account", tradition: "Passed-on story" };

export function SideBySide() {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null), touched = useRef(false);
  useEffect(() => {
    const el = box.current; if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      t = setTimeout(() => { if (!touched.current) setOn(true); }, 1400);
    }, { threshold: 0.45 });
    io.observe(el);
    return () => { io.disconnect(); clearTimeout(t); };
  }, []);
  const pick = (v: boolean) => { touched.current = true; setOn(v); };
  return (
    <div ref={box}>
      <div role="group" aria-label="How the same three entries look" className="inline-flex rounded-full border border-white/25 p-1">
        {([[false, "Any other feed"], [true, "Alienbook"]] as const).map(([v, l]) => (
          <button key={l} type="button" aria-pressed={on === v} onClick={() => pick(v)} className={`h-11 rounded-full px-5 text-[16px] font-bold transition-colors ${on === v ? (v ? "bg-[#d3f82b] text-black" : "bg-white text-black") : "text-white/75 hover:text-white"}`}>{l}</button>
        ))}
      </div>
      <ul className="mt-5 space-y-3">
        {ENTRIES.map((e, i) => {
          const c = LIGHT[e.kind], wait = { transitionDelay: on ? `${i * 220}ms` : "0ms" };
          return (
            <li key={e.date}>
              <Link href={`/atlas/timeline/${timelineSlug(e)}`} className="relative block overflow-hidden rounded-xl border bg-[#070a07] p-5 text-white transition-[border-color] duration-700 hover:text-white sm:p-6" style={{ borderColor: on ? c : "rgba(255,255,255,.16)", ...wait }}>
                <span aria-hidden className="absolute inset-0 transition-opacity duration-1000" style={{ opacity: on ? 0.2 : 0, background: `radial-gradient(90% 130% at 100% 0%, ${c}, transparent 70%)`, ...wait }} />
                <span className="relative flex items-center justify-between gap-3 text-[14px] text-white/65">
                  <span>{eventDate(e.date)}</span>
                  <span className="rounded-full px-3 py-1 text-[14px] font-bold text-black transition-all duration-500" style={{ background: c, opacity: on ? 1 : 0, transform: on ? "none" : "scale(.8)", ...wait }} aria-hidden={!on}>{PLAIN[e.kind]}</span>
                </span>
                <span className={`relative mt-2 block text-balance text-[20px] font-bold leading-[26px] transition-colors duration-700 sm:text-[23px] sm:leading-[29px] ${on ? "text-white" : "text-white/70"}`}>{e.title}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
