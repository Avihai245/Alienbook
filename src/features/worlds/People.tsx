"use client";
// Who is here: real people from Alienbook, in the same world as you right now.
import NextLink from "next/link";
import { useState } from "react";
import { ArrowUpRight, Flag } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { WORLDS, type WorldKey } from "./data";
import { MEET_PAY, type Person } from "./online";
import { TRACKS } from "./tracks";
import type { Game } from "./engine/game";

const pill = "flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[15px] font-extrabold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";
const away = (d: number) => (d > 950 ? `${(d / 1000).toFixed(1)} km away` : `${Math.max(10, Math.round(d / 10) * 10)} m away`);

export function PeopleList({ game, signedIn, onClose }: { game: Game; signedIn: boolean; onClose: () => void }) {
  const [why, setWhy] = useState<string | null>(null), [pick, setPick] = useState<string | null>(null), [, again] = useState(0), world = game.world as WorldKey | null, alone = game.save.alone, at = new Map((game.others?.list ?? []).map((q) => [q.p.tag, q.pos])), tracks = TRACKS.filter((t) => t.world === world);
  if (!signedIn) return <><h3 className="text-[22px] font-extrabold tracking-[-0.02em]">Play with real people</h3><p className="mt-2 max-w-[56ch] text-[16px] leading-6 text-white/85">Members of Alienbook meet here as themselves, with their own name. Join, and you will see who is in {world ? WORLDS[world].name : "your world"} now.</p><NextLink replace href="/auth?next=/every-world" className={`${pill} mt-5 w-fit bg-[#d3f82b] !px-6 text-[#0b0e0a]`}>Join Alienbook</NextLink></>;
  return <>
    <label className="flex cursor-pointer items-center gap-4 rounded-2xl bg-black/35 p-4"><span className="min-w-0 flex-1"><b className="block text-[17px]">Play with other people</b><span className="mt-0.5 block text-[15px] leading-[21px] text-white/80">They see your name, your being and where you are. There is no chat, only gestures. People you blocked never see you.</span></span><input type="checkbox" role="switch" checked={!alone} onChange={(e) => { game.setAlone(!e.target.checked); again((n) => n + 1); }} className="h-7 w-7 shrink-0 accent-[#d3f82b]" /></label>
    {why ? <p role="alert" className="mt-4 rounded-xl bg-[#ff4a5a]/20 px-4 py-3 text-[15px] font-bold">{why}</p> : null}
    {alone ? null : !world ? <p className="mt-5 text-[16px] leading-6 text-white/80">Land on a world to see who is there.</p> : game.here.length ? <ul className="mt-3">{game.here.map((p: Person) => { const q = at.get(p.tag); return <li key={p.tag} className="border-b border-white/12 py-3"><div className="flex flex-wrap items-center gap-x-3 gap-y-2.5"><span className="h-12 w-12 shrink-0"><BeingAvatar being={{ handle: p.handle, display_name: p.name, avatar_url: p.avatar }} /></span><span className="min-w-[130px] flex-1"><a href={`/profile/${p.handle}`} target="_blank" rel="noopener" className="flex items-center gap-1 text-[17px] font-extrabold leading-5 hover:underline"><span className="truncate">{p.name}</span><ArrowUpRight aria-hidden className="h-4 w-4 shrink-0" /></a><span className="text-[14px] text-white/70">{q ? away(q.distanceTo(game.spot)) : "Somewhere here"}{p.friend ? ", you follow them" : p.met ? ", you have met" : ""}</span></span>
      <span className="flex gap-2">{tracks.length ? <button onClick={() => setPick(pick === p.tag ? null : p.tag)} aria-expanded={pick === p.tag} className={`${pill} bg-white/12 hover:bg-white/20`}><Flag aria-hidden className="h-4 w-4" />Race</button> : null}{q ? <button onClick={() => { game.goTo_(p); onClose(); }} className={`${pill} bg-[#d3f82b] text-[#0b0e0a]`}>Find them</button> : null}</span></div>
      {pick === p.tag ? <div className="mt-3 flex flex-wrap gap-2">{tracks.map((t) => <button key={t.key} onClick={() => { const e = game.ask(p, t.key); setWhy(e); if (!e) onClose(); }} className={`${pill} bg-white/12 hover:bg-white/20`}>{t.name}</button>)}</div> : null}</li>; })}</ul>
      : <p className="mt-5 max-w-[56ch] text-[16px] leading-6 text-white/85">Nobody else is in {WORLDS[world].name} right now. When somebody comes, you will see their name over them, and greeting them for the first time pays {MEET_PAY} credits.</p>}
  </>;
}
