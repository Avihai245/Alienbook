"use client";
// Choosing a being as one complete step: the picker, the short quiz for people who are not sure, and a button that always
// stays in view and says exactly which being will be saved.
import { useState } from "react";
import { LineageQuiz } from "@/features/lineage-quiz/LineageQuiz";
import { SPECIES, type SpeciesKey } from "./species";
import { SpeciesPicker } from "./SpeciesPicker";

export function ChooseBeing({ value, photoUrl, onChange, onConfirm, busy, confirmLabel, skip }: {
  value: SpeciesKey | null;
  /** The photo that will be turned into the being, shown beside it. */
  photoUrl?: string;
  onChange: (k: SpeciesKey, aura?: string | null) => void;
  onConfirm: (k: SpeciesKey) => void;
  busy?: boolean;
  confirmLabel?: (name: string) => string;
  skip?: { label: string; onClick: () => void };
}) {
  const [quiz, setQuiz] = useState(false);
  const main = "flex h-12 w-full items-center justify-center rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50";
  if (quiz) {
    return (
      <div>
        <LineageQuiz quick onExit={() => setQuiz(false)} actions={(r) => (
          <>
            <button type="button" onClick={() => { onChange(r.primary, r.aura); setQuiz(false); }} className={main}>Choose {SPECIES[r.primary].name}</button>
            <button type="button" onClick={() => setQuiz(false)} className="h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text">I&apos;ll choose myself</button>
          </>
        )} />
      </div>
    );
  }
  return (
    <div>
      {value !== "human" ? <button type="button" onClick={() => onChange("human")} className="mb-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl border border-ab-line2 px-4 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.05]">Stay human</button> : null}
      <SpeciesPicker value={value} photoUrl={photoUrl} onChange={(k) => onChange(k)} onHelp={() => setQuiz(true)} />
      <div className="sticky bottom-[var(--being-bar,0px)] z-20 -mx-4 mt-4 border-t border-ab-line bg-ab-bg/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
        <button type="button" disabled={!value || busy} onClick={() => value && onConfirm(value)} className={main}>{busy ? "Saving…" : value ? (confirmLabel?.(SPECIES[value].name) ?? `Continue as ${SPECIES[value].name}`) : "Choose a being to continue"}</button>
        {skip ? <button type="button" onClick={skip.onClick} className="mt-1 h-11 w-full text-[14px] font-bold text-ab-muted hover:text-ab-text">{skip.label}</button> : null}
      </div>
    </div>
  );
}
