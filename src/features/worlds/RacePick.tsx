"use client";
// Choosing a race: the track, and for the road, the car and its color. Used on the race pages and in the open world.
import { useState } from "react";
import { Flag, Rocket } from "lucide-react";
import { WORLDS } from "./data";
import { GARAGE } from "./garage";
import { COLORS, RACERS, TRACKS, clock, type Ride, type Track } from "./tracks";

const ring = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";
const LOOKS = [...new Set(RACERS.map((r) => r.look))];
const NAMES: Record<string, string> = { "#e9edf2": "White", "#17191d": "Black", "#c8102e": "Red", "#1f5fbf": "Blue", "#d3f82b": "Lime", "#ff8ae8": "Pink", "#ff6a13": "Orange", "#2a8a6a": "Green" };
export const dayOf = (t: Track) => `${t.rain > 0.3 ? "Rain, " : ""}${t.hour > 19 || t.hour < 5 ? "night" : t.hour > 17 ? "sunset" : t.hour < 10 ? "morning" : "day"}`.replace(/^./, (c) => c.toUpperCase());

export function RacePick({ kinds, races, first, go, onGo }: { kinds: Track["kind"][]; races: Record<string, number>; first?: Partial<Ride>; go: string; onGo: (r: Ride) => void }) {
  const list = TRACKS.filter((t) => kinds.includes(t.kind)), [key, setKey] = useState(first?.key ?? list[0].key), [look, setLook] = useState(first?.look ?? "one"), [color, setColor] = useState(first?.color ?? COLORS[4]), t = list.find((x) => x.key === key) ?? list[0];
  return (
    <div>
      <div role="radiogroup" aria-label="Track" className="grid gap-3 sm:grid-cols-2">
        {list.map((x) => { const on = x.key === t.key, best = races[x.key]; return <button key={x.key} role="radio" aria-checked={on} onClick={() => setKey(x.key)} className={`relative flex min-h-[172px] flex-col justify-end overflow-hidden rounded-2xl bg-black p-4 text-left ${ring} ${on ? "outline outline-4 outline-[#d3f82b]" : ""}`}>
          <img src={`/games/worlds/tracks/${x.key}.webp`} alt="" loading="lazy" width={800} height={450} className="absolute inset-0 h-full w-full object-cover" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
          <span className="relative flex items-center gap-1.5 text-[14px] font-bold text-white/85">{x.kind === "ship" ? <Rocket aria-hidden className="h-4 w-4" /> : <Flag aria-hidden className="h-4 w-4" />}{WORLDS[x.world].name}, {dayOf(x).toLowerCase()}</span><b className="relative mt-0.5 text-[21px] font-extrabold leading-6">{x.name}</b><span className="relative mt-1 text-[15px] leading-5 text-white/90">{x.line}</span>{best ? <span className="relative mt-1.5 text-[14px] font-bold tabular-nums text-[#d3f82b]">Your best {clock(best)}</span> : null}
        </button>; })}
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-5">
        {t.kind === "car" ? <><fieldset><legend className="text-[16px] font-extrabold">Car</legend><div className="mt-2 flex flex-wrap gap-2">{LOOKS.map((l) => <button key={l} aria-pressed={l === look} onClick={() => setLook(l)} className={`h-12 rounded-full px-4 text-[15px] font-bold ${ring} ${l === look ? "bg-white text-black" : "bg-white/12 hover:bg-white/20"}`}>{GARAGE[l].model === "ONE" ? "ALIENBOOK ONE" : GARAGE[l].model}</button>)}</div></fieldset>
          <fieldset><legend className="text-[16px] font-extrabold">Color</legend><div className="mt-2 flex flex-wrap gap-2.5">{COLORS.map((c) => <button key={c} aria-label={NAMES[c]} aria-pressed={c === color} onClick={() => setColor(c)} className={`h-11 w-11 rounded-full ring-inset ring-white/30 ${ring} ${c === color ? "outline outline-[3px] outline-offset-[3px] outline-white" : "ring-1"}`} style={{ background: c }} />)}</div></fieldset></> : null}
        <button onClick={() => onGo({ key: t.key, look, color })} className={`h-16 rounded-full bg-[#d3f82b] px-9 text-[21px] font-extrabold text-[#0b0e0a] transition-transform active:scale-95 ${ring}`}>{go}</button>
      </div>
      <p className="mt-3 text-[15px] leading-6 text-white/75">{t.kind === "car" ? "All race cars are equally fast. Pick the one you like." : "You fly your own ship. In a race, every ship is equally fast."}</p>
    </div>
  );
}
