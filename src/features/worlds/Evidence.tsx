"use client";
// The evidence in the game: what a piece says when you stop at it, and the list of all of them.
import { ArrowUpRight, Check, Play } from "lucide-react";
import { WORLDS, planetOf, type WorldKey } from "./data";
import { EVIDENCE_PAY, EXHIBITS, KIND, exhibitsOf, seenKey, type Exhibit } from "./evidence";
import type { Game } from "./engine/game";

const pill = "flex h-10 shrink-0 items-center justify-center rounded-full px-4 text-[14px] font-extrabold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";
const away = (d: number) => (d > 950 ? `${(d / 1000).toFixed(1)} km away` : `${Math.max(10, Math.round(d / 10) * 10)} m away`);

export function Reader({ e, first, onClose }: { e: Exhibit; first: boolean; onClose: () => void }) {
  return <div role="dialog" aria-modal="true" aria-labelledby="ev-title" className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-black/60 p-4" style={{ touchAction: "pan-y" }}>
    <article className="ab-in my-auto w-full max-w-[680px] rounded-3xl bg-[#101018] p-6 ring-1 ring-white/15 sm:p-8">
      <p className="text-[15px] font-bold text-white/75">{e.when}. {KIND[e.kind]}{first ? <span className="text-[#d3f82b]">. +{EVIDENCE_PAY.one} credits</span> : null}</p>
      <h2 id="ev-title" className="mt-1 text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[38px]">{e.title}</h2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2 sm:gap-7"><section><h3 className="text-[17px] font-extrabold text-[#d3f82b]">On record</h3><p className="mt-1.5 text-[16px] leading-6 text-white/90">{e.record}</p></section><section><h3 className="text-[17px] font-extrabold">Claimed, not shown</h3><p className="mt-1.5 text-[16px] leading-6 text-white/90">{e.claim}</p></section></div>
      <p className="mt-5 text-[14px] text-white/65">Source: <a href={e.source.url} target="_blank" rel="noreferrer" className="underline hover:text-white">{e.source.label}</a></p>
      <div className="mt-5 flex flex-wrap gap-2.5"><button autoFocus onClick={onClose} className={`${pill} !h-12 gap-2 bg-[#d3f82b] !px-6 !text-[16px] text-[#0b0e0a]`}><Play aria-hidden className="h-4 w-4" fill="currentColor" strokeWidth={0} />Back to the game</button><a href={e.read.href} target="_blank" rel="noopener" className={`${pill} !h-12 gap-1.5 bg-white/12 !text-[16px] hover:bg-white/20`}>{e.read.label}<ArrowUpRight aria-hidden className="h-4 w-4" /></a></div>
    </article></div>;
}

export function EvidenceList({ game, onClose, onGo }: { game: Game; onClose: () => void; onGo: (w: WorldKey) => void }) {
  const here = game.world as WorldKey | null, found = game.save.found, near = new Map(game.evidence().map((x) => [x.e.key, x.dist])), worlds = [...new Set(EXHIBITS.map((e) => e.world))].sort((a, b) => Number(b === here) - Number(a === here)), n = EXHIBITS.filter((e) => found.includes(seenKey(e))).length;
  return <><p className="max-w-[62ch] text-[16px] leading-6 text-white/85">Real cases from Alienbook, out in the world. Each one says what is on record and what is only claimed. You have found {n} of {EXHIBITS.length}. Each pays {EVIDENCE_PAY.one} credits, and the last one {EVIDENCE_PAY.all.toLocaleString("en-US")}.</p>
    {worlds.map((w) => <section key={w} className="mt-6"><div className="flex items-center gap-3"><h3 className="min-w-0 flex-1 text-[19px] font-extrabold">{WORLDS[w].name}</h3>{w === here ? null : planetOf(w) === "earth" ? <button onClick={() => onGo(w)} className={`${pill} bg-[#d3f82b] text-[#0b0e0a]`}>Go there</button> : <span className="text-[14px] text-white/70">Fly there in your ship</span>}</div>
      <ul className="mt-1">{exhibitsOf(w).map((e) => <li key={e.key} className="flex min-h-[60px] items-center gap-3 border-b border-white/12 py-2.5"><span className="min-w-0 flex-1"><b className="flex items-center gap-1.5 text-[16px] leading-5">{e.title}{found.includes(seenKey(e)) ? <Check aria-label="Found" className="h-4 w-4 shrink-0 text-[#d3f82b]" strokeWidth={3} /> : null}</b><span className="text-[14px] text-white/70">{KIND[e.kind]}{near.has(e.key) ? `, ${away(near.get(e.key)!)}` : ""}</span></span>{w === here ? <button onClick={() => { game.goThere("ev-" + e.key); onClose(); }} className={`${pill} bg-white/12 hover:bg-white/20`}>Show the way</button> : null}</li>)}</ul></section>)}</>;
}
