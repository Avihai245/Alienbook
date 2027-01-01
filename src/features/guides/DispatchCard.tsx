"use client";
// A news post: the article it shares, told as a short briefing. A real photo with the headline, one key point at a time,
// then the sources. The photo is a file photo and says so.
// Swipe it, step through it, or press Play and it runs by itself. Every word comes from the article.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, Pause, Play } from "lucide-react";
import { reducedMotion } from "@/features/brand/useCanvasLoop";
import { hostOf } from "@/features/briefs/text";
import type { Profile } from "@/lib/types";
import { useDispatchBrief } from "./briefs";
import { orderOf, realSources, type Dispatch } from "./guides";
import { photoFor, type Pool } from "./photos";
import { pageOf } from "@/features/pages/pages";

const SLIDE_MS = 5000;
const KIND: Record<string, string> = { wire: "News", archive: "Case file", timeline: "On this subject, from history", lesson: "Learn" };
const PAGE_KIND: Record<string, string> = { aliennews: "UFO news", alienspace: "Space news", alienresearch: "Discovery", alientech: "AI & tech", alienbusiness: "Business", aliendaily: "Everyday" };
const ORDER_POOL: Record<string, Pool> = { navigators: "space", keepers: "news", tuners: "ancient" };
const arrow = "absolute top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/85 sm:flex";

export function DispatchCard({ author, dispatch }: { author: Profile; dispatch: Dispatch }) {
  const page = pageOf(author), order = orderOf(author);
  const color = page?.color ?? order.color, kind = dispatch.ref.split(":")[0];
  const brief = useDispatchBrief(dispatch.ref);
  const points = (brief?.key_points ?? []).filter(Boolean).slice(0, 4);
  const sources = realSources(brief?.sources);
  const photo = photoFor(dispatch.title, dispatch.body, kind === "wire" ? page?.pool ?? ORDER_POOL[order.key] : "record", dispatch.ref);
  const count = 1 + points.length + (sources.length ? 1 : 0);
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);

  const go = (i: number, jump = false) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: jump || reducedMotion() ? "auto" : "smooth" });
  };
  const step = (i: number) => { setPlaying(false); go(i); };
  useEffect(() => {
    if (!playing) return;
    if (at >= count - 1) { setPlaying(false); return; }
    const t = setTimeout(() => go(at + 1), SLIDE_MS);
    return () => clearTimeout(t);
  }, [playing, at, count]);

  const slide = "relative h-full w-full shrink-0 snap-start overflow-hidden";
  const kicker = "text-[12px] font-bold uppercase leading-4 tracking-[0.14em]";
  return (
    <section aria-roledescription="carousel" aria-label={`Briefing: ${dispatch.title}`} data-dispatch={dispatch.ref}
      className="relative mt-3 aspect-[4/5] w-full overflow-hidden rounded-2xl border border-ab-line bg-[#05070a] text-white sm:aspect-[16/11]">
      <img src={photo.src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      <div ref={track} onPointerDown={() => setPlaying(false)} onWheel={() => setPlaying(false)}
        onScroll={(e) => { const el = e.currentTarget; setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        className="ab-noscroll relative flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden">
        <div className={slide} role="group" aria-label={`1 of ${count}`}>
          <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black via-black/55 via-45% to-black/10" />
          <Link href={dispatch.path} className="absolute inset-0 flex flex-col justify-end p-4 pb-[60px] sm:p-6 sm:pb-[72px]">
            <span className={`self-start rounded-md px-2 py-1 text-[#07090c] ${kicker}`} style={{ background: color }}>{(kind === "wire" && page && PAGE_KIND[page.handle]) || KIND[kind]}</span>
            <span dir="auto" className="mt-2.5 line-clamp-5 font-display text-[25px] font-extrabold leading-[1.14] tracking-[-0.015em] text-white [text-shadow:0_1px_18px_rgb(0_0_0/.55)] sm:text-[31px]">{dispatch.title}</span>
          </Link>
          <p className="pointer-events-none absolute inset-x-3 top-5 m-0 text-[12px] leading-4 text-white/90 [text-shadow:0_1px_3px_rgb(0_0_0/.9)] sm:inset-x-5">
            {photo.art ? "Illustration" : "File photo"}: {photo.caption}. <a href={photo.page} target="_blank" rel="noopener noreferrer" className="pointer-events-auto underline!">{photo.credit}</a>
          </p>
        </div>
        {points.map((p, i) => (
          <div key={i} role="group" aria-label={`${i + 2} of ${count}`} className={`${slide} flex flex-col justify-center bg-black/80 px-6 pb-12 pt-8 sm:px-14`}>
            <span className={kicker} style={{ color }}>Key point {i + 1} of {points.length}</span>
            <p dir="auto" className="mt-3 text-[22px] font-bold leading-[1.3] sm:text-[27px]">{p}</p>
          </div>
        ))}
        {sources.length ? (
          <div role="group" aria-label={`${count} of ${count}`} className={`${slide} flex flex-col justify-center bg-black/85 px-6 pb-12 pt-8 sm:px-14`}>
            <span className={kicker} style={{ color }}>Check it yourself</span>
            <ul className="mt-2">
              {sources.slice(0, 3).map((s) => (
                <li key={s.url} className="border-b border-white/15"><a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 py-2.5 hover:underline">
                  <span className="min-w-0 flex-1"><span className="line-clamp-1 text-[15px] font-semibold leading-5">{s.title}</span><span className="block truncate text-[13px] leading-4 text-white/70">{hostOf(s.url)}</span></span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-white/70" aria-hidden /></a></li>
              ))}
            </ul>
            <Link href={dispatch.path} className="mt-4 inline-flex h-10 items-center gap-1.5 self-start rounded-full bg-[#d3f82b] px-4 text-[15px] font-bold text-[#04110e] hover:bg-[#e1ff4d]">Read the full article<ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
        ) : null}
      </div>
      {count > 1 ? (
        <>
          <div aria-hidden className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex gap-1">
            {Array.from({ length: count }, (_, i) => (
              <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                {i <= at ? <span key={`${i === at && playing}`} className="block h-full origin-left bg-white" style={i === at && playing ? { animation: `ab-prog ${SLIDE_MS}ms linear both` } : undefined} /> : null}
              </span>
            ))}
          </div>
          {at > 0 ? <button type="button" onClick={() => step(at - 1)} aria-label="Previous" className={`${arrow} left-2`}><ChevronLeft className="h-5 w-5" /></button> : null}
          {at < count - 1 ? <button type="button" onClick={() => step(at + 1)} aria-label="Next" className={`${arrow} right-2`}><ChevronRight className="h-5 w-5" /></button> : null}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-center justify-between sm:inset-x-5 sm:bottom-4">
            <button type="button" onClick={() => { if (playing) { setPlaying(false); return; } if (at >= count - 1) { go(0, true); setAt(0); } setPlaying(true); }}
              className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-bold text-black hover:bg-white/85">
              {playing ? <Pause className="h-4 w-4" fill="currentColor" aria-hidden /> : <Play className="h-4 w-4" fill="currentColor" aria-hidden />}{playing ? "Pause" : at >= count - 1 ? "Play again" : "Play briefing"}
            </button>
            <span className="text-[13px] font-semibold tabular-nums text-white/85">{sources.length ? `${sources.length} ${sources.length === 1 ? "source" : "sources"} · ` : ""}{at + 1}/{count}</span>
          </div>
        </>
      ) : null}
    </section>
  );
}
