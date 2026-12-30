"use client";
// The one place to choose a being (sign-up and the avatar studio). Three rules keep it clear: the being you have chosen is
// always shown large with its name and what it looks like; faces are grouped by appearance, not by lore; and the button
// that confirms names the being it will save.
import { useState } from "react";
import { Check, HelpCircle } from "lucide-react";
import { LineagePhoto } from "./LineagePhoto";
import { SPECIES, type SpeciesKey } from "./species";
import { LOOKS, LOOK_GROUPS, groupShowing } from "./looks";

export function SpeciesPicker({ value, onChange, onHelp }: {
  value: SpeciesKey | null;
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
      <div aria-live="polite" className="flex items-center gap-4 rounded-3xl border border-ab-line bg-ab-surf p-3">
        <span className="block h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-ab-surf2 sm:h-36 sm:w-36">{value ? <LineagePhoto key={value} species={value} alt={s!.name} /> : <span aria-hidden className="flex h-full w-full items-center justify-center text-[44px] font-black text-ab-muted">?</span>}</span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-ab-muted">{s ? "Your being" : "No being chosen yet"}</span>
          <span className="block text-[26px] font-black leading-8 tracking-[-0.02em] text-ab-text">{s ? s.name : "Tap a face"}</span>
          <span className="mt-1 block text-[14px] leading-5 text-ab-text2">{value ? LOOKS[value] : "You will see it here, with what it looks like."}</span>
        </span>
      </div>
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
