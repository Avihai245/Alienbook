"use client";
// The files of the story, at the desk in the Open Files: read what you have, and decide what happens to them.
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { ENDS, FILES, type Told } from "./files";
import type { Game } from "./engine/game";

const pill = "flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-[16px] font-extrabold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70";

export function Papers({ game, onClose }: { game: Game; onClose: () => void }) {
  const top = useRef<HTMLHeadingElement>(null); useEffect(() => { top.current?.focus({ preventScroll: true }); }, []);
  const s = game.save, [sure, setSure] = useState<Told | null>(null), ask = game.deciding, go = (t: Told) => { game.decide(t); onClose(); };
  return <div role="dialog" aria-modal="true" aria-labelledby="papers-title" className="absolute inset-0 z-20 flex justify-center overflow-y-auto bg-black/60 p-4" style={{ touchAction: "pan-y" }}>
    <article className="ab-in my-auto w-full max-w-[760px] rounded-3xl bg-[#101018] p-6 ring-1 ring-white/15 sm:p-8">
      <h2 ref={top} tabIndex={-1} id="papers-title" className="outline-none text-[30px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[38px]">{ask ? "You have all four" : s.told === "kept" ? "Given back" : `${s.files.length} of ${FILES.length} files`}</h2>
      <p className="mt-2 max-w-[60ch] text-[15px] leading-[22px] text-white/75">This is the story of the game. We made it up. The cases on the long walls are real, and each one says what is on record.</p>
      <ul className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">{FILES.map((f) => { const on = s.files.includes(f.key) && s.told !== "kept"; return <li key={f.key}><h3 className={`text-[19px] font-extrabold ${on ? "text-[#d3f82b]" : "text-white/75"}`}>File {f.no}{on ? `. ${f.title}` : ""}</h3><p className={`mt-1 text-[16px] leading-6 ${on ? "text-white/90" : "text-white/75"}`}>{on ? f.text : s.told === "kept" ? "You gave it back." : "Still in a base."}</p></li>; })}</ul>
      {ask ? <section aria-labelledby="papers-ask" className="mt-7 border-t border-white/15 pt-5"><h3 id="papers-ask" className="text-[21px] font-extrabold">What happens to them?</h3><p className="mt-1 text-[15px] text-white/75">You decide once.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">{(["open", "kept"] as const).map((t) => <button key={t} aria-pressed={sure === t} onClick={() => setSure(t)} className={`rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 ${sure === t ? "bg-[#d3f82b]/12 ring-2 ring-[#d3f82b]" : "bg-white/8 hover:bg-white/12"}`}><b className="block text-[18px] font-extrabold leading-6">{ENDS[t].pick}</b><span className="mt-1 block text-[15px] leading-[21px] text-white/80">{ENDS[t].what}</span></button>)}</div></section> : null}
      <div className="mt-6 flex flex-wrap gap-2.5">{sure ? <button onClick={() => go(sure)} className={`${pill} bg-[#d3f82b] text-[#0b0e0a]`}>{ENDS[sure].pick}</button> : null}<button onClick={onClose} className={`${pill} ${ask ? "bg-white/12 hover:bg-white/20" : "bg-[#d3f82b] text-[#0b0e0a]"}`}><Play aria-hidden className="h-4 w-4" fill="currentColor" strokeWidth={0} />{ask ? "Not yet" : "Back to the game"}</button></div>
    </article></div>;
}
