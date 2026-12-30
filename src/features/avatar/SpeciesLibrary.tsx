"use client";
import { LineagePhoto } from "@/features/species/LineagePhoto";
// /species — lineage reference library. Static lore from the design (NW.ALL + NW.DNA) with real member
// counts from species_population() for the nine lineages that exist as a profile species.
// The design's per-lineage "reference portrait" upload is an admin/CMS tool and is not exposed here.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { DB_SPECIES } from "@/features/species/tribes";
import { speciesPopulation } from "@/lib/api-extra";
import { pluralize } from "@/lib/format";
import { LINEAGES, dnaFor } from "./lineages";

export function SpeciesLibrary() {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    speciesPopulation().then((c) => alive && setCounts(c ?? {})).catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, []);
  const isDb = (k: string) => (DB_SPECIES as readonly string[]).includes(k);

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 flex h-[53px] items-center gap-4 bg-ab-bg/80 px-4 backdrop-blur-xl md:top-0">
        <Link href="/atlas" aria-label="Back to the Record" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><ArrowLeft className="h-5 w-5" strokeWidth={2} /></Link>
        <div className="min-w-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Every species</h1><p className="truncate text-[13px] leading-4 text-ab-muted">{LINEAGES.length} to choose from, human included</p></div>
      </div>
      <section className="relative m-4 overflow-hidden rounded-[18px] bg-[#010202] text-white">
        <div aria-hidden className="flex h-[210px] justify-center sm:h-[270px]">{(["felinoid", "grey", "human", "reptilian", "aquatic"] as const).map((k, i) => <img key={k} src={`/species/${k}.webp`} alt="" width={560} height={560} decoding="async" className={`h-full w-auto max-w-none [mask-image:radial-gradient(closest-side,#000_60%,transparent)] ${i ? "-ml-[90px] sm:-ml-[130px]" : ""}`} />)}</div>
        <div className="relative -mt-8 px-5 pb-6 text-center"><h2 className="text-[32px] leading-[1] sm:text-[48px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" }}>Which one are you?</h2><p className="mx-auto mt-3 max-w-[440px] text-balance text-[17px] leading-6 text-white/85">Set any of them on your profile, and change it when you like. The stories behind them come from belief and tradition.</p></div>
      </section>
      {failed ? <p role="alert" className="mx-5 mb-4 rounded-xl border border-ab-danger/40 bg-ab-danger/10 px-3 py-2 text-[13px] text-ab-danger">Member counts couldn&apos;t load right now.</p> : null}
      <ul className="grid grid-cols-2 gap-px border-y border-ab-line bg-ab-line sm:grid-cols-3">
        {LINEAGES.map((l) => {
          const dna = dnaFor(l);
          const n = counts?.[l.key];
          return (
            <li key={l.key} className="flex flex-col bg-ab-bg">
              <Link href={`/atlas/${l.key}`} aria-label={`${l.name}: the dossier`} className="group relative block aspect-[4/5] w-full overflow-hidden bg-ab-surf">
                <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 38%, ${l.color}44 0%, transparent 62%), linear-gradient(180deg, #0b0a14 0%, #05040a 100%)` }} />
                <div className="absolute inset-0 transition-transform duration-700 group-hover:scale-[1.05]"><LineagePhoto species={l.key} alt={`${l.name} portrait`} /></div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <span className="absolute bottom-3 left-3 right-3 flex items-center gap-2"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: l.color, boxShadow: `0 0 14px ${l.color}` }} /><span className="truncate text-[15px] font-bold text-white">{l.name}</span></span>
                <span className="absolute right-3 top-3 font-mono text-[10px] tracking-[0.14em] text-white/50">{dna.code}</span>
              </Link>
              <div className="flex flex-1 flex-col gap-2 px-3 pb-4 pt-3">
                <p className="text-[13px] leading-[18px] text-ab-text2">{l.description}</p>
                <ul className="flex flex-wrap gap-1" aria-label={`${l.name} traits`}>
                  {dna.traits.map((t) => <li key={t} className="rounded-full bg-ab-surf2 px-2 py-0.5 text-[11px] font-semibold text-ab-text2">{t}</li>)}
                </ul>
                <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                  {isDb(l.key) ? (
                    counts ? <span className="text-[12px] font-semibold tabular-nums text-ab-text">{pluralize(n ?? 0, "member")}</span>
                      : failed ? <span className="text-[12px] text-ab-muted">—</span>
                      : <span className="ab-skeleton h-3.5 w-16 rounded" aria-label="Loading member count" />
                  ) : <span className="text-[12px] text-ab-muted">Avatar style</span>}
                  <Link href={`/atlas/${l.key}`} className="inline-flex items-center gap-1 text-[12px] font-bold text-ab-ink hover:underline">Dossier</Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
