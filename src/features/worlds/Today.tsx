"use client";
// Today's three and what happens over the cities on the hour: on the first screen and in the game.
import { useEffect, useState } from "react";
import { Check, Coins } from "lucide-react";
import { craftOf } from "./cases";
import { TODAY_ALL, inWords, liveList, tasksOf, type Now, type Today } from "./live";

const n = (v: number) => Math.floor(v).toLocaleString("en-US");
/** The time now, once a second. Nothing on the server, whose clock says another hour than yours. */
export function useClock() { const [t, set] = useState<number | null>(null); useEffect(() => { set(Date.now()); const i = setInterval(() => set(Date.now()), 1000); return () => clearInterval(i); }, []); return t; }
const hour = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function TodayList({ today }: { today: Today }) {
  const day = new Date().toISOString().slice(0, 10), got = today.day === day ? today.got : {}, list = tasksOf(day), done = list.filter((t) => (got[t.key] ?? 0) >= t.n).length;
  return <div><p className="text-[15px] leading-6 text-white/80">{done === 3 ? "All done. Three new ones tomorrow." : <>Finish all three for <b className="text-white">{n(TODAY_ALL)} credits</b> more.</>}</p>
    <ul className="mt-2 divide-y divide-white/12">{list.map((t) => { const k = Math.min(t.n, got[t.key] ?? 0), ok = k >= t.n; return <li key={t.key} className="flex items-center gap-3.5 py-3"><span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ok ? "bg-[#d3f82b] text-[#0b0e0a]" : "bg-white/12"}`}>{ok ? <Check aria-label="Done" className="h-5 w-5" strokeWidth={3} /> : <span className="text-[13px] font-extrabold tabular-nums">{Math.floor((k / t.n) * 100)}%</span>}</span><span className="min-w-0 flex-1"><b className="block text-[17px] leading-6">{t.text}</b>{t.n > 1 && !ok ? <span className="block text-[14px] font-semibold text-white/70">{n(k)} of {n(t.n)}{t.unit ? ` ${t.unit}` : ""}</span> : null}</span><span className="flex items-center gap-1 text-[16px] font-extrabold tabular-nums"><Coins aria-hidden className="h-4 w-4 text-[#d3f82b]" />{n(t.pay)}</span></li>; })}</ul></div>;
}

/** What is on, what comes next, and the real case behind it. `go` is there in the game only. */
export function LiveList({ done, go }: { done: number; go?: (l: Now) => void }) {
  const t = useClock(); if (t === null) return <div className="h-[196px]" />; const l = liveList(t, 3), q = l[0], c = craftOf(q.live.ship), had = done === q.id;
  return <div>
    <div className={`rounded-2xl p-4 ${q.on && !had ? "bg-[#d3f82b] text-[#0b0e0a]" : "bg-black/35"}`}><p className="text-[15px] font-bold tabular-nums">{had ? "You did this one" : q.on ? `On now, ${inWords(q.left)} left` : `Starts in ${inWords(q.left)}`}</p><p className="mt-0.5 text-[22px] font-extrabold leading-7 tracking-[-0.02em]">{q.live.name}</p>
      <p className={`mt-1 text-[15px] leading-[21px] ${q.on && !had ? "text-black/75" : "text-white/80"}`}>{q.live.goal}. Pays {n(q.live.pay)} credits.{c && q.live.key !== "stones" ? <> After <a href={c.link} target="_blank" rel="noopener" className="font-bold underline">{c.case}, {c.year}</a>.</> : null}</p>
      {go && q.on && !had ? <button onClick={() => go(q)} className="mt-3 h-11 rounded-full bg-[#0b0e0a] px-5 text-[15px] font-extrabold text-white transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-black/40">Show me the way</button> : null}</div>
    <ul className="mt-2 divide-y divide-white/12">{l.slice(1).map((x) => <li key={x.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[16px]"><b>{x.live.name}</b><span className="font-semibold tabular-nums text-white/75">{hour(x.starts)}</span></li>)}</ul></div>;
}
