"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { SpeciesPicker } from "@/features/species/SpeciesPicker";
import { SPECIES, isSpeciesKey, type SpeciesKey } from "@/features/species/species";
import { AvatarStudio, AvatarTabBar } from "./AvatarStudio";
import { PhotoPortrait } from "./PhotoPortrait";
import { SceneStudio } from "./SceneStudio";

/** /avatar — "My photo, transformed" (AI species portrait) and the illustrated studio. */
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
          <h1 className="text-[26px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">See yourself as {SPECIES[sp].name}</h1>
          <p className="mt-1 text-[15px] text-ab-text2">
            Your photo, reborn in your lineage — same you, cosmic origin.{" "}
            <button type="button" onClick={() => setChoosing((v) => !v)} className="font-bold text-ab-ink hover:underline">{choosing ? "Done" : "Change lineage"}</button>{" · "}<Link href="/reading" className="font-bold text-ab-ink hover:underline">Not sure? Take the reading</Link>
          </p>
          {choosing ? <div className="mt-4"><SpeciesPicker value={sp} onChange={(k) => { setSpecies(k); setChoosing(false); }} aura={aura} compact /></div> : null}
          <div className="mt-6"><PhotoPortrait key={sp} species={sp} aura={aura} onSkip={() => setTab("illustrated")} /></div>
          <SceneStudio species={sp} aura={aura} />
        </div>
      ) : <AvatarStudio />}
    </main>
  );
}
