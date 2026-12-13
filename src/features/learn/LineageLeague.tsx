"use client";
// Lineage League: which lineage learned most this week, and the top seekers. Resets every Monday (UTC).
import Link from "next/link";
import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/AuthProvider";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";

type League = { lineages: { species: string; points: number; seekers: number }[]; seekers: { handle: string; name: string; species: string; points: number }[] };

export function LineageLeague() {
  const { profile } = useAuth();
  const [d, setD] = useState<League | null>(null);
  useEffect(() => { let on = true; supabase().rpc("lineage_league").then(({ data }) => on && setD((data as League) ?? { lineages: [], seekers: [] })); return () => { on = false; }; }, []);
  const mine = profile ? speciesKeyFromName((profile as { species?: string | null }).species ?? null) : null;
  const rows = (d?.lineages ?? []).map((r) => ({ ...r, key: speciesKeyFromName(r.species) }));
  const max = Math.max(1, ...rows.map((r) => r.points));
  return (
    <section className="border-b border-ab-line px-5 py-6 md:px-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[20px] font-extrabold text-ab-text"><Trophy className="h-5 w-5 text-ab-ink" />Lineage League</h2>
        <span className="text-[12px] text-ab-muted">This week · resets Monday</span>
      </div>
      {d === null ? <div className="ab-skeleton mt-4 h-32 rounded-2xl" /> : rows.length === 0 ? (
        <p className="mt-3 text-[15px] leading-6 text-ab-muted">The week is young and the board is open. Every piece you read and every quick check you answer lifts your lineage{mine ? <> (<b className="text-ab-text">{SPECIES[mine].name}</b>)</> : null}.</p>
      ) : (
        <>
          <ol className="mt-4 space-y-2">
            {rows.slice(0, 8).map((r, i) => (
              <li key={r.species} className={`rounded-xl px-3 py-2 ${r.key === mine ? "bg-ab-accent/10 ring-1 ring-ab-accent/40" : ""}`}>
                <div className="flex items-center justify-between text-[14px]"><span className="font-bold text-ab-text">{i + 1}. {SPECIES[r.key].name}{r.key === mine ? " · you" : ""}</span><span className="text-ab-muted">{r.points} karma · {r.seekers} {r.seekers === 1 ? "seeker" : "seekers"}</span></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-ab-surf"><div className="h-full rounded-full" style={{ width: `${(r.points / max) * 100}%`, background: SPECIES[r.key].badgeColor }} /></div>
              </li>
            ))}
          </ol>
          {d.seekers.length ? (
            <>
              <h3 className="mt-5 text-[15px] font-extrabold text-ab-text">Top seekers</h3>
              <ol className="mt-2 grid gap-1 sm:grid-cols-2">
                {d.seekers.map((s, i) => (
                  <li key={s.handle}><Link href={`/profile/${s.handle}`} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[14px] hover:bg-ab-text/[0.04]"><span className="truncate"><b className="text-ab-text">{i + 1}. {s.name}</b> <span className="text-ab-muted">@{s.handle}</span></span><span className="shrink-0 text-ab-muted">{s.points}</span></Link></li>
                ))}
              </ol>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
