"use client";
// Who you are in Every World: all 29 peoples with the faces they have in the game, and the ship each of them flies.
import Link from "next/link";
import { ArrowUpRight, Check, Zap } from "lucide-react";
import { BEINGS, beingOf, faceOf, type BeingKey } from "./data";
import { craftOf, type Proof } from "./cases";

/** What a label on a case means, in a few words. */
const PROOF: Record<Proof, string> = { Documented: "Official records exist", Testimony: "Told by witnesses", Explained: "Probably explained", Disputed: "Disputed", "Old text": "From an old text" };

export function Chooser({ being, woman, mine, onPick }: { being: BeingKey; woman: boolean; /** The species on the player's profile. */ mine: BeingKey | null; onPick: (k: BeingKey, woman: boolean) => void }) {
  const b = beingOf(being), c = craftOf(b.ship)!, list = mine ? [beingOf(mine), ...BEINGS.filter((x) => x.key !== mine)] : BEINGS, out = c.link.startsWith("http");
  return (
    <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-7">
      <div className="overflow-hidden rounded-[28px] bg-white/[0.07] sm:grid sm:grid-cols-2 lg:block">
        <div className="relative aspect-[1/1] sm:aspect-auto lg:aspect-[4/5]"><img key={faceOf(being, woman)} src={faceOf(being, woman)} alt={`${b.name}, as you look in the game`} className="ab-in absolute inset-0 h-full w-full object-cover object-top" /><span aria-hidden className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/85 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4"><h3 className="text-[34px] font-extrabold leading-[36px] tracking-[-0.03em]">{b.name}</h3>
            {being === "human" ? <div role="radiogroup" aria-label="Body" className="flex shrink-0 gap-1 rounded-full bg-black/60 p-1">{([[false, "Man"], [true, "Woman"]] as const).map(([w, t]) => <button key={t} role="radio" aria-checked={woman === w} onClick={() => onPick("human", w)} className={`h-10 rounded-full px-4 text-[15px] font-extrabold ${woman === w ? "bg-[#d3f82b] text-[#0b0e0a]" : "text-white"}`}>{t}</button>)}</div> : null}</div></div>
        <div className="p-4 sm:self-center lg:self-auto" aria-live="polite">
          <p className="text-[17px] font-bold leading-6">{b.line}</p>
          <p className="mt-2 flex gap-2 text-[15px] leading-[22px] text-white/85"><Zap aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-[#d3f82b]" /><span><b className="text-white">{b.powerName}.</b> {b.powerLine}</span></p>
        </div>
      </div>
      <div className="min-w-0">
        {/* On a phone the faces are a rail under your thumb, so that the big face stays in view. */}
        <div role="radiogroup" aria-labelledby="who" className="-mx-4 grid grid-flow-col grid-rows-2 auto-cols-[82px] gap-x-2 gap-y-2.5 overflow-x-auto overscroll-x-contain px-4 py-1 sm:mx-0 sm:grid-flow-row sm:grid-cols-6 sm:grid-rows-none sm:auto-cols-auto sm:gap-2.5 sm:overflow-visible sm:p-0 xl:grid-cols-8">
        {list.map((x) => { const on = x.key === being; return <button key={x.key} role="radio" aria-checked={on} onClick={() => onPick(x.key, woman)} className="group flex flex-col gap-1.5 text-left focus-visible:outline-none"><span className={`relative block aspect-square w-full overflow-hidden rounded-2xl bg-white/10 group-focus-visible:ring-4 group-focus-visible:ring-white/70 ${on ? "ring-4 ring-[#d3f82b]" : ""}`}><img src={faceOf(x.key, woman)} alt="" loading="lazy" width={480} height={640} className="h-full w-full object-cover object-[50%_18%] transition-transform duration-200 group-hover:scale-105" />{on ? <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#d3f82b] text-[#0b0e0a]"><Check aria-hidden className="h-4 w-4" strokeWidth={3} /></span> : null}</span><span className={`hyphens-manual text-[13px] font-bold leading-4 sm:text-[14px] xl:text-[13px] ${on ? "text-[#d3f82b]" : "text-white/90"}`} lang="en">{x.name.replace("Interdim", "Inter\u00addim")}{x.key === mine ? <span className="block text-[12px] text-white/70">Your profile</span> : null}</span></button>; })}
        </div>
        <section aria-label="Your ship" className="mt-5 overflow-hidden rounded-[28px] bg-white/[0.07] sm:grid sm:grid-cols-[1.1fr_1fr]">
          <img key={c.key} src={`/games/worlds/ships/${c.key}.webp`} alt={`Your ship, ${c.name}`} width={640} height={360} className="ab-in aspect-video h-full w-full object-cover" />
          <div className="p-4 sm:self-center sm:p-5">
            <p className="text-[22px] font-extrabold leading-7 tracking-[-0.02em]">Your ship: {c.name}</p>
            <p className="mt-0.5 text-[14px] font-bold leading-5 text-[#d3f82b]">{c.case}, {c.place}, {c.year}</p>
            <p className="mt-2 text-[15px] leading-[22px] text-white/85">{c.seen}</p>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-white/75"><span>{PROOF[c.proof]}</span><Link href={c.link} target="_blank" rel={out ? "noreferrer" : undefined} className="inline-flex min-h-8 items-center gap-1 font-bold text-white underline-offset-4 hover:underline">{out ? "Read about the case" : "Read it in the Atlas"}<ArrowUpRight aria-hidden className="h-4 w-4" /></Link></p>
          </div>
        </section>
      </div>
    </div>
  );
}
