"use client";
// The week: the tower that everybody builds, and which kind of being holds each neighborhood.
import Link from "next/link";
import { Check } from "lucide-react";
import { WORLDS, beingOf, faceOf } from "./data";
import { inWords } from "./live";
import { DAY_MAX, GOAL, HOODS, weekEnds } from "./turf";
import { tripTo } from "./route";
import type { Game } from "./engine/game";

const n = (v: number) => v.toLocaleString("en-US"), button = "flex h-11 shrink-0 items-center justify-center rounded-full bg-white/12 px-4 text-[15px] font-extrabold hover:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";
const left = (ms: number) => { const d = Math.floor(ms / 86_400_000); return d > 0 ? `${d} ${d === 1 ? "day" : "days"}` : inWords(Math.max(0, ms)); };
export function Turf({ game, signedIn, onClose }: { game: Game; signedIn: boolean; onClose: () => void }) {
  const w = game.week; if (!w) return null; const me = beingOf(game.save.being), held = HOODS.filter((h) => w.hoods[h.key]), mine = held.filter((h) => w.hoods[h.key]!.being === me.key).length, go = (trip: Parameters<Game["goTrip"]>[0]) => { game.goTrip(trip); onClose(); };
  return <section aria-labelledby="turf" className="mb-8">
    <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h3 id="turf" className="text-[22px] font-extrabold tracking-[-0.02em]">This week, together</h3><span className="text-[15px] font-bold text-white/75">{left(weekEnds(w.week) - Date.now())} left</span></div>
    <p className="mt-1 max-w-[60ch] text-[15px] leading-[21px] text-white/80">{w.total >= GOAL ? "The goal is reached. The tower in Las Vegas gets a new floor on Monday, and it stays." : `Every job, race, stunt and find counts. At ${GOAL} the tower in Las Vegas gets a new floor, and it stays.`}</p>
    <div role="progressbar" aria-label="Points of all players this week" aria-valuemin={0} aria-valuemax={GOAL} aria-valuenow={Math.min(GOAL, w.total)} className="mt-3 h-3 overflow-hidden rounded-full bg-black/45"><div className="h-full rounded-full bg-[#d3f82b]" style={{ width: `${Math.min(100, (w.total / GOAL) * 100)}%` }} /></div>
    <p className="mt-2 flex flex-wrap gap-x-5 text-[15px] tabular-nums text-white/85"><span><b>{n(w.total)}</b> of {GOAL}</span><span>{w.floors.length} {w.floors.length === 1 ? "floor" : "floors"} so far</span>{signedIn ? <span>You today: <b>{w.mine}</b> of {DAY_MAX}</span> : null}</p>
    {signedIn ? null : <p className="mt-2 text-[15px] text-white/80"><Link href="/auth?next=/every-world" className="font-bold text-white underline">Join Alienbook</Link> and what you do counts here too.</p>}
    <button onClick={() => go(tripTo("earth", "tower"))} className={`${button} mt-3`}>Go to the tower</button>
    <h3 className="mt-7 text-[22px] font-extrabold tracking-[-0.02em]">Who holds the neighborhoods</h3>
    <p className="mt-1 max-w-[60ch] text-[15px] leading-[21px] text-white/80">You play for the {me.name} side. What you do counts in the neighborhood you do it in, and on Monday everything starts again.{mine ? ` Your side holds ${mine} now.` : ""}</p>
    <ul className="mt-3 divide-y divide-white/12">{HOODS.map((h) => { const q = w.hoods[h.key], own = q?.being === me.key; return <li key={h.key} className="flex items-center gap-3 py-2.5">
      {q ? <img src={faceOf(q.being)} alt="" className={`h-11 w-11 shrink-0 rounded-full bg-black/40 object-cover ${own ? "ring-2 ring-[#d3f82b]" : ""}`} /> : <span aria-hidden className="h-11 w-11 shrink-0 rounded-full border-2 border-dashed border-white/30" />}
      <span className="min-w-0 flex-1"><b className="block text-[16px] leading-5">{h.name}{h.w ? <span className="font-semibold text-white/75">, {WORLDS[h.w].name}</span> : null}</b><span className={`mt-0.5 flex items-center gap-1 text-[14px] leading-5 ${own ? "text-[#d3f82b]" : "text-white/75"}`}>{own ? <Check aria-hidden className="h-4 w-4 shrink-0" /> : null}{q ? `${beingOf(q.being).name}, ${n(q.points)}${q.next ? `. ${beingOf(q.next).name} is ${n(q.behind)} behind` : ""}` : "Nobody yet"}</span></span>
      {h.w ? <button onClick={() => go({ w: h.w!, x: h.x, z: h.z, label: h.name })} aria-label={`Show the way to ${h.name}`} className={button}>Go</button> : null}</li>; })}</ul></section>;
}
