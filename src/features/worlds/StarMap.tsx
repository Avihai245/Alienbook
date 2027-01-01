"use client";
// The universe on one sheet: three galaxies, the worlds in them, where you are and the way you chose.
import { Check } from "lucide-react";
import { CITIES, GALAXIES, WORLDS, galaxyWith, nextGalaxy, planetOf, type GalaxyKey, type WorldKey } from "./data";
import { holes } from "./route";

/** Where each world stands on the sheet, in percent of its galaxy. */
const SPOT: Record<string, [number, number, number]> = { earth: [40, 40, 54], moon: [68, 22, 26], mars: [22, 74, 38], saturn: [78, 72, 46], veya: [34, 34, 50], nimbus: [70, 62, 54], tides: [22, 80, 40], draxis: [42, 42, 56], ember: [76, 76, 46] };
const name = (w: WorldKey) => (planetOf(w) === "earth" ? "Earth" : WORLDS[w].name);

export function StarMap({ here, galaxy, to, at, onPick }: { here: WorldKey | null; galaxy: GalaxyKey; to: WorldKey | null; at: WorldKey | null; onPick: (w: WorldKey) => void }) {
  const goal = to ? galaxyWith(to).key : null, jumps = goal ? holes(galaxy, goal) : 0, on = new Set<GalaxyKey>(); if (goal) { let g = galaxy; on.add(g); for (let i = 0; i < jumps; i++) { g = nextGalaxy(g).key; on.add(g); } }
  return <div className="grid gap-2 sm:grid-cols-3">{GALAXIES.map((g) => <div key={g.key} className={`relative h-[200px] overflow-hidden rounded-2xl sm:h-[230px] ${on.has(g.key) ? "ring-2 ring-[#d3f82b]" : ""}`} style={{ background: `radial-gradient(circle at 30% 30%, ${g.nebula[0]}55, transparent 60%), radial-gradient(circle at 78% 80%, ${g.nebula[1]}55, transparent 62%), #05060d` }}>
    <p className="absolute left-3.5 top-2.5 z-[1] text-[15px] font-extrabold">{g.name}</p>{g.key === galaxy ? <p className="absolute right-3.5 top-2.5 z-[1] text-[13px] font-bold text-[#d3f82b]">You are here</p> : null}
    {g.bodies.map((b) => { const [x, y, r] = SPOT[b.key], land = b.land, mine = land && here && planetOf(here) === land, goal = land && to && planetOf(to) === land, ball = <span aria-hidden className={`block rounded-full ${goal ? "ring-4 ring-[#d3f82b]" : mine ? "ring-4 ring-white" : ""}`} style={{ width: r, height: r, background: `radial-gradient(circle at 32% 28%, ${b.colors[2]}, ${b.colors[1]} 38%, ${b.colors[0]} 78%)`, boxShadow: "inset -6px -8px 14px rgba(0,0,0,.55)" }} />;
      const text = <span className="mt-1 flex items-center gap-1 whitespace-nowrap text-[13px] font-bold">{b.name}</span>, pos = { left: `${x}%`, top: `${y + 6}%` }; return land ? <button key={b.key} aria-pressed={!!at && planetOf(at) === land} onClick={() => onPick(land)} className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl px-2 py-1.5 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 ${at && planetOf(at) === land ? "bg-white/20" : ""}`} style={pos}>{ball}{text}</button> : <span key={b.key} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center px-2 py-1.5 text-white/60" style={pos}>{ball}{text}</span>; })}
  </div>)}</div>;
}
/** The cities of a planet, or the one world it is. */
export const worldsOf = (w: WorldKey): WorldKey[] => (planetOf(w) === "earth" ? CITIES.map((c) => c.key) : [w]);
export const worldName = name;
/** The steps of a trip, as a short numbered list. */
export function Legs({ list }: { list: string[] }) { return <ol className="mt-2 grid gap-1.5">{list.map((l, i) => <li key={l} className="flex items-center gap-2.5 text-[15px] font-semibold leading-5"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-black/15 text-[13px] font-extrabold tabular-nums">{list.length > 1 ? i + 1 : <Check aria-hidden className="h-4 w-4" />}</span>{l}</li>)}</ol>; }
