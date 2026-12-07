"use client";
import { CreditsBadge } from "@/features/credits/CreditsBadge";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { SpeciesPicker } from "@/features/species/SpeciesPicker";
import { SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { AvatarStudio, AvatarTabBar } from "./AvatarStudio";
import { PhotoPortrait } from "./PhotoPortrait";
import { SceneStudio } from "./SceneStudio";
import { LineagePhoto } from "@/features/species/LineagePhoto";

/** /avatar — "My photo, transformed" (AI species portrait) and the illustrated studio. */
function StepTitle({ n, title, sub }: { n: number; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-accent text-[15px] font-black text-ab-onaccent">{n}</span>
      <div><h2 className="text-[19px] font-extrabold leading-8 text-ab-text">{title}</h2>{sub ? <p className="text-[14px] leading-5 text-ab-muted">{sub}</p> : null}</div>
    </div>
  );
}

export function AvatarPage() {
  const { profile } = useAuth();
  const [tab, setTab] = useState<"photo" | "illustrated">("photo");
  const mine = profile && isSpeciesKey(profile.species) ? profile.species : null;
  const [species, setSpecies] = useState<SpeciesKey | null>(null);
  const [choosing, setChoosing] = useState(false);
  useEffect(() => { const q = new URLSearchParams(window.location.search).get("species"); if (isSpeciesKey(q)) setSpecies(q); }, []);
  const sp = species ?? mine ?? "starseed";
  const aura = profile?.aura_color ?? SPECIES[sp].defaultAura;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <AvatarTabBar tab={tab} onTab={setTab} />
      {tab === "photo" ? (
        <div className="mx-auto max-w-[620px] px-4 py-6">
          <h1 className="text-[26px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">Your avatar studio</h1>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2"><p className="text-[15px] text-ab-text2">Three steps: choose your lineage, turn your photo into it, then shoot photo kits to post.</p><CreditsBadge /></div>

          <section className="mt-6 rounded-3xl border border-ab-line p-4">
            <StepTitle n={1} title="Your lineage" />
            <div className="mt-3 flex items-center gap-4">
              <span className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl ring-2 ring-ab-accent/60"><LineagePhoto species={sp} alt={SPECIES[sp].name} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-ab-muted">You are creating as</p>
                <p className="text-[24px] font-black leading-7 text-ab-text">{SPECIES[sp].name}</p>
                <p className="mt-0.5 line-clamp-2 text-[13px] text-ab-muted">{SPECIES[sp].description}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setChoosing((v) => !v)} className="h-9 rounded-full bg-ab-text px-4 text-[13px] font-bold text-ab-bg">{choosing ? "Done" : "Choose another lineage"}</button>
                  <Link href="/reading" className="flex h-9 items-center rounded-full border border-ab-line2 px-4 text-[13px] font-bold text-ab-text">Not sure? Take the reading</Link>
                </div>
              </div>
            </div>
            {choosing ? <div className="mt-4"><SpeciesPicker value={sp} onChange={(k) => { setSpecies(k); setChoosing(false); }} aura={aura} compact /></div> : null}
          </section>

          <section className="mt-4 rounded-3xl border border-ab-line p-4">
            <StepTitle n={2} title={`Become ${SPECIES[sp].name}`} sub="Upload a clear photo of your face. We keep your features and make you the real thing." />
            <div className="mt-4"><PhotoPortrait key={sp} species={sp} aura={aura} onSkip={() => setTab("illustrated")} /></div>
          </section>

          <section className="mt-4 rounded-3xl border border-ab-line p-4">
            <StepTitle n={3} title="Photo kits" sub="Pick a kit and get three photos of your character, ready to post." />
            <SceneStudio species={sp} aura={aura} />
          </section>
        </div>
      ) : <AvatarStudio />}
    </main>
  );
}
