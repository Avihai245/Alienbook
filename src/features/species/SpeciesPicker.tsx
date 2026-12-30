"use client";
// The one place to choose a being (sign-up and the avatar studio). Three rules keep it clear: the being you have chosen is
// always shown large with its name and what it looks like; faces are grouped by appearance, not by lore; and the button
// that confirms names the being it will save.
import { useState } from "react";
import { Check, HelpCircle } from "lucide-react";
import { Stage } from "@/features/avatar/Stage";
import { LineagePhoto } from "./LineagePhoto";
import { SPECIES, type SpeciesKey } from "./species";
import { LOOKS, LOOK_GROUPS, groupShowing } from "./looks";

export function SpeciesPicker({ value, photoUrl, onChange, onHelp }: {
  value: SpeciesKey | null;
  photoUrl?: string;
  onChange: (k: SpeciesKey) => void;
  /** Opens the short quiz for people who are not sure. */
  onHelp?: () => void;
}) {
  const [picked, setGroup] = useState<string | null>(null);
  const group = picked ?? groupShowing(value); // follows the choice until someone opens a group themselves
  const list = LOOK_GROUPS.find((g) => g.key === group)!.members;
  const s = value ? SPECIES[value] : null;
  return (
    <div>
      <Stage species={value} className="aspect-[5/4] w-full sm:aspect-[16/10]" over={
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/95 via-black/60 to-transparent p-4 pt-20">
          <span className="min-w-0">
            <span className="block text-[30px] font-black leading-9 tracking-[-0.02em] text-white">{s ? s.name : "Tap a face"}</span>
            <span className="mt-0.5 block text-[14px] leading-5 text-white/85">{value ? LOOKS[value] : "You will see your being here, in its own world."}</span>
          </span>
          {photoUrl ? <img src={photoUrl} alt="Your photo" className="h-20 w-16 shrink-0 rounded-xl border-2 border-white/80 object-cover" /> : null}
        </div>
      }>
        {value ? <span key={value} className="block h-full w-full animate-rise motion-reduce:animate-none"><LineagePhoto species={value} alt={s!.name} className="object-[50%_25%]" /></span> : <span aria-hidden className="flex h-full w-full items-center justify-center pb-16 text-[96px] font-black text-white/25">?</span>}
      </Stage>
      <div role="group" aria-label="Kinds of beings" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {LOOK_GROUPS.map((g) => (
          <button type="button" key={g.key} aria-pressed={group === g.key} onClick={() => setGroup(g.key)}
            className={`h-10 shrink-0 rounded-full px-4 text-[14px] font-bold transition-colors ${group === g.key ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted hover:text-ab-text"}`}>{g.name}</button>
        ))}
      </div>
      <div role="group" aria-label="Beings" className="mt-3 grid grid-cols-3 gap-2.5">
        {list.map((k) => {
          const on = value === k;
          return (
            <button type="button" aria-pressed={on} key={k} onClick={() => onChange(k)} title={LOOKS[k]}
              className={`relative overflow-hidden rounded-2xl border-2 bg-ab-surf text-left transition-colors ${on ? "border-ab-accent" : "border-transparent hover:border-ab-line2"}`}>
              <span className="block aspect-square w-full overflow-hidden"><LineagePhoto species={k} /></span>
              <span className="flex min-h-[40px] items-center justify-center px-1 py-1.5 text-center text-[13px] font-bold leading-4 text-ab-text [overflow-wrap:anywhere]">{SPECIES[k].name}</span>
              {on ? <span aria-hidden className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent"><Check className="h-4 w-4" strokeWidth={3} /></span> : null}
            </button>
          );
        })}
      </div>
      {onHelp ? <button type="button" onClick={onHelp} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><HelpCircle className="h-4 w-4" />Not sure? Answer 5 quick questions</button> : null}
    </div>
  );
}
