// One arrival file: the Moon that night, the star whose light is as old as you are, and the nearest entry on the Record.
import Link from "next/link";
import { timelineSlug } from "@/features/briefs/slug";
import { eventDate } from "@/features/atlas/format";
import { LIGHT } from "@/features/atlas/galaxy";
import { LEDGER } from "@/features/atlas/Ledger";
import { moonPath, type Arrival } from "./arrival";

export function MoonDisc({ a, className = "" }: { a: Arrival; className?: string }) {
  return (
    <svg viewBox="-60 -60 120 120" role="img" aria-label={`${a.moon.name}, ${a.lit}% lit`} className={`overflow-visible ${className}`}>
      <defs>
        <radialGradient id="mn-s" cx="40%" cy="35%" r="75%"><stop stopColor="#fffdf0" /><stop offset=".7" stopColor="#dfe3c8" /><stop offset="1" stopColor="#a9b08c" /></radialGradient>
        <radialGradient id="mn-h"><stop offset=".62" stopColor="#d3f82b" stopOpacity=".45" /><stop offset="1" stopColor="#d3f82b" stopOpacity="0" /></radialGradient>
      </defs>
      <circle r="78" fill="url(#mn-h)" /><circle r="50" fill="#0b0e08" stroke="#d3f82b" strokeOpacity=".5" strokeWidth=".7" />
      <path d={moonPath(a.moon, 50)} fill="url(#mn-s)" />
      <g fill="#6d7357" opacity=".22"><circle cx="-14" cy="-16" r="11" /><circle cx="12" cy="-20" r="8" /><circle cx="20" cy="2" r="10" /><circle cx="-24" cy="8" r="13" /><circle cx="2" cy="26" r="6" /></g>
    </svg>
  );
}

export function ArrivalCard({ a }: { a: Arrival }) {
  return (
    <article className="grid gap-8 !px-0 text-white md:grid-cols-[minmax(200px,300px)_1fr] md:items-center md:gap-14">
      <MoonDisc a={a} className="ab-moon-in mx-auto w-[210px] md:w-full" />
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-[#d3f82b]">Arrived {a.long}</p>
        <h3 className="mt-2 text-balance text-[clamp(30px,4.4vw,52px)] leading-[1.04] text-white" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.03em" }}>Under a {a.moon.name}, {a.lit}% lit.</h3>
        <dl className="mt-7 space-y-5 text-[17px] leading-[26px] text-white/80">
          <div><dt className="font-bold text-white">Your star is {a.star.name}</dt><dd>It is about {Math.round(a.star.ly)} light-years away. The light it sends you tonight left {a.star.line}.</dd></div>
          <div>
            <dt className="font-bold text-white">{a.eventLine}</dt>
            <dd><Link href={`/atlas/timeline/${timelineSlug(a.event)}`} className="text-white underline decoration-white/35 underline-offset-4 hover:decoration-[#d3f82b]">{a.event.title}</Link> <span className="text-[14px]" style={{ color: LIGHT[a.event.kind] }}>{LEDGER[a.event.kind].label}, {eventDate(a.event.date)}</span></dd>
          </div>
          {a.since > 0 ? <div><dt className="font-bold text-white">{a.since} {a.since === 1 ? "entry" : "entries"} since</dt><dd>That is how much the Record has grown in your lifetime.</dd></div> : null}
        </dl>
      </div>
    </article>
  );
}
