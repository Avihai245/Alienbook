"use client";
import { ImageDown } from "lucide-react";
import { ShareButton } from "@/features/share/ShareButton";
import type { Three } from "./chart";
import { match } from "./readings";
import { matchPicture, skyUrl } from "./pictures";
import { display, SignFigure } from "./ui";

/** Two skies side by side, and how they fit by the old rules. `a` is the person looking. */
export function MatchCard({ a, b, names = ["You", "Them"] }: { a: Three; b: Three; names?: [string, string] }) {
  const m = match(a, b);
  const side = (t: Three, who: string) => <div className="flex w-[104px] flex-col items-center text-center sm:w-[150px]"><SignFigure sign={t.sun.key} color={t.sun.color} className="h-20 w-20 sm:h-28 sm:w-28" /><span className="mt-3 text-[14px] text-white/75">{who}</span><span className="text-[17px] font-bold leading-5" style={{ color: t.sun.color }}>{t.sun.name}</span></div>;
  return (
    <div className="ab-in overflow-hidden rounded-2xl bg-[#080a14] p-5 text-white sm:p-7" aria-live="polite">
      <div className="flex items-center justify-between">
        {side(a, names[0])}
        <p className="text-[76px] leading-none tabular-nums text-[color:#d3f82b] sm:text-[116px]" style={display}><span className="sr-only">Score: </span>{m.score}</p>
        {side(b, names[1])}
      </div>
      <h3 className="mt-5 text-center text-[32px] leading-9 sm:text-[38px]" style={display}>{m.word}</h3>
      <dl className="mt-5 space-y-4 text-[16px] leading-6">{m.lines.map((l) => <div key={l.title}><dt className="font-bold">{l.title}</dt><dd className="text-white/85">{l.say}</dd></div>)}</dl>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => void matchPicture(a, b, m)} className="inline-flex h-12 items-center gap-2 rounded-full bg-[#d3f82b] px-6 text-[16px] font-bold text-black transition-colors hover:bg-[#c2e620]"><ImageDown className="h-5 w-5" strokeWidth={2} />Get the picture</button>
        <ShareButton direct url={skyUrl(a)} text={`Our skies: ${m.score}. ${m.word}. How do we fit?`} label="Send it" className="[&>button]:h-12 [&>button]:border-white/40 [&>button]:text-white" />
      </div>
      <p className="mt-4 text-[14px] leading-5 text-white/65">A game with old rules: it counts the angles between your Suns, Moons and rising signs. People are more than that.</p>
    </div>
  );
}
