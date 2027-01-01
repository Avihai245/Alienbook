"use client";
// What you see while you race: your place, the lap, the clock, the boost, and the countdown.
import { ChevronsUp } from "lucide-react";
import type { RaceHud as Hud } from "./engine/race";
import { clock } from "./tracks";

const TH = ["", "st", "nd", "rd", "th", "th", "th"];
export function RacePlace({ r, touch }: { r: Hud; touch: boolean }) {
  return <div className="ew-text min-w-0"><p className="flex items-baseline gap-0.5 font-extrabold leading-none tracking-[-0.04em]"><span className={touch ? "text-[46px]" : "text-[84px]"}>{r.place}</span><span className={touch ? "text-[18px]" : "text-[30px]"}>{TH[r.place]}</span><span className={`ml-2 tracking-normal ${touch ? "text-[15px]" : "text-[20px]"}`}>of {r.of}</span></p>
    <p className={`mt-1 font-extrabold tabular-nums ${touch ? "text-[17px]" : "text-[26px]"}`}>{clock(r.time)}</p>{r.laps > 1 ? <p className={`font-bold ${touch ? "text-[14px]" : "text-[18px]"}`}>Lap {r.lap} of {r.laps}</p> : null}
    {touch ? null : <ol className="mt-3 space-y-0.5 text-[16px] font-bold [@media(max-height:640px)]:hidden">{r.board.map((b, i) => <li key={b.name} className={`flex w-[210px] gap-2.5 rounded-md px-2 py-0.5 ${b.you ? "bg-[#d3f82b] text-[#0b0e0a] [text-shadow:none]" : ""}`}><span className="w-3 tabular-nums">{i + 1}</span><span className="flex-1">{b.name}</span>{b.you || Math.abs(b.gap) > 9e5 ? null : <span className="tabular-nums">{b.gap > 0 ? "+" : ""}{b.gap} m</span>}</li>)}</ol>}</div>;
}
export function RaceBoost({ r, touch }: { r: Hud; touch: boolean }) {
  return <div className={`absolute left-1/2 -translate-x-1/2 ${touch ? "bottom-[calc(14px+env(safe-area-inset-bottom))] w-[110px] portrait:bottom-[calc(178px+env(safe-area-inset-bottom))]" : "bottom-[78px] w-[340px]"}`}><p className={`ew-text flex items-center justify-center gap-1.5 font-extrabold ${touch ? "text-[14px]" : "text-[17px]"}`}><ChevronsUp aria-hidden className="h-5 w-5 text-[#d3f82b]" />Boost{touch ? null : <span className="font-semibold text-white/85">hold Shift</span>}</p><span role="meter" aria-label="Boost" aria-valuenow={Math.round(r.boost * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 block h-3 overflow-hidden rounded-full bg-black/60 ring-1 ring-white/35"><span className="block h-full rounded-full bg-[#d3f82b] transition-[width] duration-150" style={{ width: `${r.boost * 100}%` }} /></span></div>;
}
export function RaceCall({ r }: { r: Hud }) {
  const big = r.phase === "count" && r.count < 4 ? String(r.count) : r.phase === "go" && r.time < 1 ? "GO" : null;
  return <>{big ? <p key={big} role="status" className={`ab-in ew-text absolute inset-x-0 top-[20%] text-center text-[clamp(130px,26vw,280px)] font-extrabold leading-none tracking-[-0.06em] ${big === "GO" ? "text-[#d3f82b]" : ""}`}>{big}</p> : null}{r.note && !big ? <p key={r.note} role="status" className="ab-in ew-text absolute inset-x-4 top-[30%] text-center text-[clamp(28px,5vw,52px)] font-extrabold leading-tight tracking-[-0.03em]">{r.note}</p> : null}</>;
}
