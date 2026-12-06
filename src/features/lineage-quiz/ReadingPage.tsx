"use client";
// /reading: the Lineage Reading for anyone who doesn't know their lineage yet (or wants to check).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Check, ScanFace, Send } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { toast } from "@/components/ui/toast";
import { updateMyProfile } from "@/lib/api";
import { SPECIES, type SpeciesKey } from "@/features/species/species";
import { LineageQuiz, ReadingCard, loadReading } from "./LineageQuiz";
import type { Reading } from "./quiz";
import type { AppError } from "@/lib/errors";

export function ReadingActions({ r }: { r: Reading }) {
  const { user, profile, refreshProfile } = useAuth();
  const router = useRouter();
  const [saved, setSaved] = useState<SpeciesKey | null>(null);
  const claim = async (k: SpeciesKey) => {
    if (!user || !profile) return router.push("/auth?next=/reading");
    try { await updateMyProfile(profile.id, { species: k, ...(r.aura ? { aura_color: r.aura } : {}) }); await refreshProfile(); setSaved(k); toast(`Welcome home, ${SPECIES[k].name} ✦`); }
    catch (e) { toast.error("Couldn't save", (e as AppError).message); }
  };
  const blend = r.strands.map((x) => `${x.pct}% ${SPECIES[x.key].name}`).join(" · ");
  const btn = "flex h-12 items-center justify-center gap-2 rounded-full text-[15px] font-bold";
  return (
    <>
      <button onClick={() => claim(r.primary)} className={`${btn} bg-ab-accent text-ab-onaccent`}>{saved === r.primary ? <><Check className="h-5 w-5" />{SPECIES[r.primary].name} is your lineage</> : `Make ${SPECIES[r.primary].name} my lineage`}</button>
      {r.hybrid ? <button onClick={() => claim("hybrid")} className={`${btn} border border-ab-line2 text-ab-text`}>{saved === "hybrid" ? <><Check className="h-5 w-5" />You are Hybrid</> : "I'm a hybrid: make me Hybrid"}</button> : null}
      <Link href={`/avatar?species=${saved ?? r.primary}`} className={`${btn} border border-ab-line2 text-ab-text`}><ScanFace className="h-5 w-5" />Transform my photo into {SPECIES[saved ?? r.primary].name}</Link>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => user ? compose.open({ text: `My Lineage Reading on Alienbook: ${blend} ✦\nWhat's yours? alienbook.io/reading` }) : router.push("/auth?next=/reading")} className={`${btn} h-11 border border-ab-line2 text-[14px] text-ab-text`}><Send className="h-4 w-4" />Share it</button>
        <Link href={`/atlas/${r.primary}`} className={`${btn} h-11 border border-ab-line2 text-[14px] text-ab-text`}><BookOpen className="h-4 w-4" />Read the dossier</Link>
      </div>
    </>
  );
}

export function ReadingPage() {
  const [prev, setPrev] = useState<Reading | null>(null);
  const [again, setAgain] = useState(false);
  useEffect(() => { setPrev(loadReading()); }, []);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Lineage Reading" sub="13 questions · about 2 minutes" />
      <div className="mx-auto max-w-[640px] px-4 py-6">
        {prev && !again ? (
          <>
            <ReadingCard r={prev} actions={<ReadingActions r={prev} />} onRestart={() => setAgain(true)} />
          </>
        ) : (
          <>
            {!again ? <div className="mb-6 rounded-2xl border border-ab-line bg-gradient-to-br from-violet-500/15 to-transparent p-5">
              <p className="text-[20px] font-extrabold text-ab-text">Not sure which lineage you are?</p>
              <p className="mt-1 text-[15px] leading-6 text-ab-muted">Answer a few questions about the sky you were born under, where you feel at home, your dreams and your gifts. We&apos;ll weave your answers across all 29 lineages and show your blend.</p>
            </div> : null}
            <LineageQuiz actions={(r) => <ReadingActions r={r} />} />
          </>
        )}
      </div>
    </main>
  );
}
