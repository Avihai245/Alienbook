"use client";
// The sky right now: where the Moon is, whether Mercury is going backwards, and today's reading for a sign.
import { useEffect, useMemo, useState } from "react";
import { moonPhase } from "@/features/sky/sky";
import { MoonGlyph } from "@/features/sky/SkyNow";
import { longitude, mercury, moonLeaves, signAt } from "./chart";
import { SIGNS, signOf } from "./signs";
import { phaseLine, today } from "./readings";
import { display, H2, SignFigure } from "./ui";

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
export function SkyToday({ sign, fixed = false, title = "The sky today" }: { sign?: string; /** On a sign's own page: no choice of sign. */ fixed?: boolean; title?: string }) {
  const [now, setNow] = useState<Date | null>(null), [own, setOwn] = useState<string | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 900_000); return () => clearInterval(t); }, []);
  useEffect(() => { setOwn(null); }, [sign]);
  const sky = useMemo(() => (now ? { moon: signAt(longitude("Moon", now)), leaves: moonLeaves(now), phase: moonPhase(now), merc: mercury(now) } : null), [now]);
  const you = signOf(own ?? sign), r = you && sky ? today(you, sky.moon) : null;
  const leaves = sky && now ? sky.leaves.toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : "";
  return (
    <section aria-labelledby="today" className="px-4 pt-12">
      <h2 id="today" className={`${H2} scroll-mt-20`} style={display}>{title}</h2>
      {!sky ? <div className="ab-skeleton mt-4 h-[230px] rounded-2xl" /> : (
        <>
          {fixed ? null : <div role="group" aria-label="Your sign" className="ab-noscroll -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">{SIGNS.map((s) => <button key={s.key} type="button" aria-pressed={s === you} onClick={() => setOwn(s.key)} className={`h-11 shrink-0 rounded-full px-4 text-[15px] font-bold transition-colors ${s === you ? "bg-ab-text text-ab-bg" : "bg-ab-surf2 text-ab-text hover:bg-ab-line2"}`}>{s.name}</button>)}</div>}
          <div className="mt-4 overflow-hidden rounded-2xl bg-[#080a14] text-white">
            <div className="flex items-start gap-4 p-5" aria-live="polite">
              <div className="min-w-0 flex-1">
                {you && r ? <>{title.startsWith(you.name) ? null : <p className="text-[15px] font-bold" style={{ color: you.color }}>{you.name} today</p>}<p className="mt-1 text-[28px] leading-8" style={display}>{r.theme}</p><p className="mt-2 text-[17px] leading-[26px] text-white/90">{r.say}</p></>
                  : <><p className="text-[28px] leading-8" style={display}>The Moon is in {sky.moon.name}</p><p className="mt-2 text-[17px] leading-[26px] text-white/90">Pick your sign to read what that means for you, by the old rules.</p></>}
              </div>
              {you ? <SignFigure sign={you.key} color={you.color} className="mt-1 h-20 w-20 shrink-0 sm:h-28 sm:w-28" /> : null}
            </div>
            <dl className="divide-y divide-white/12 border-t border-white/12 text-[16px] leading-6">
              <div className="flex items-center gap-4 px-5 py-4"><span className="shrink-0"><MoonGlyph illumination={sky.phase.illumination} waxing={sky.phase.waxing} size={44} /></span><div><dt className="font-bold">Moon in {sky.moon.name} until {leaves}</dt><dd className="text-white/75">{phaseLine(sky.phase.illumination, sky.phase.waxing)}</dd></div></div>
              <div className="flex items-center gap-4 px-5 py-4"><svg aria-hidden viewBox="0 0 44 44" className="h-11 w-11 shrink-0"><circle cx="22" cy="22" r="18" fill="none" stroke="#fff" strokeOpacity=".25" strokeDasharray="2 4" /><circle cx={sky.merc.retro ? 9 : 35} cy="10" r="5" fill="#b9c3cf" /><circle cx="22" cy="22" r="4" fill="#ffd25e" /></svg>
                <div><dt className="font-bold">{sky.merc.retro ? "Mercury is retrograde" : "Mercury is not retrograde"}</dt><dd className="text-white/75">{sky.merc.retro ? `Until ${day(sky.merc.to)}. By tradition: read it twice before you press send.` : `So that one is on you. The next time is ${day(sky.merc.from!)} to ${day(sky.merc.to)}.`}</dd></div></div>
            </dl>
          </div>
        </>
      )}
    </section>
  );
}
