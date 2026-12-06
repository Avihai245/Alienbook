"use client";
import Link from "next/link";
import { useState } from "react";
import { Crown, Landmark, Waves } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { DB_SPECIES } from "@/features/species/tribes";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { useAsync } from "@/features/extras/shared/api";
import { DemoBadge, Skeleton, chipCls } from "@/features/extras/shared/ui";
import type { Profile } from "@/lib/types";

type Row = Pick<Profile, "id" | "handle" | "display_name" | "species" | "aura_color" | "avatar_url" | "is_demo" | "followers_count" | "posts_count" | "bio">;

async function listCreators(species: string | null, realOnly: boolean, limit: number): Promise<Row[]> {
  let q = supabase().from("profiles").select("id,handle,display_name,species,aura_color,avatar_url,is_demo,followers_count,posts_count,bio")
    .eq("account_status", "active").order("followers_count", { ascending: false }).order("posts_count", { ascending: false }).limit(limit);
  if (species) q = q.eq("species", species);
  if (realOnly) q = q.eq("is_demo", false);
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return (data ?? []) as Row[];
}

export function CreatorsDirectory() {
  const [species, setSpecies] = useState<string | null>(null);
  const [realOnly, setRealOnly] = useState(false);
  const [limit, setLimit] = useState(24);
  const q = useAsync(() => listCreators(species, realOnly, limit), [species, realOnly, limit]);
  const paths = [
    { icon: Waves, title: "Channel Creator", body: "Teach a path in the Academy and open your own frequency channel." },
    { icon: Landmark, title: "Community Builder", body: "Gather beings around a shared frequency and moderate it your way." },
    { icon: Crown, title: "Galactic Influencer", body: "Grow an audience with transmissions that elevate the galaxy." },
  ];
  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0"><h1 className="text-[20px] font-bold leading-6 text-ab-text">Creators</h1></div>
      <section className="border-b border-ab-line px-5 py-10 text-center" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(211,248,43,0.12), transparent 60%)" }}>
        <h2 className="text-[32px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text @xl:text-[42px] @xl:leading-[46px]">Transmit your wisdom.<br />Find your beings.</h2>
        <p className="mx-auto mt-3 max-w-[460px] text-[16px] leading-6 text-ab-muted">The beings who elevate the galaxy, ranked by the people who follow them. Choose your creator path.</p>
      </section>
      <section className="grid gap-3 p-4 @2xl:grid-cols-3">
        {paths.map((p) => (
          <div key={p.title} className="flex flex-col rounded-2xl border border-ab-line bg-ab-surf p-5">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ab-text/[0.06] text-ab-text"><p.icon className="h-6 w-6" strokeWidth={1.75} /></span>
            <h3 className="mt-3 text-[19px] font-extrabold text-ab-text">{p.title}</h3>
            <p className="mt-1 flex-1 text-[14px] leading-5 text-ab-muted">{p.body}</p>
            <div className="mt-4 flex items-center justify-between gap-2"><span className="rounded-full border border-ab-line2 px-3 py-1 text-[12px] font-semibold text-ab-text2">Program coming soon</span><Link href="/creator" className="text-[13px] font-bold text-ab-ink hover:underline">Studio →</Link></div>
          </div>
        ))}
      </section>
      <section className="px-4 pb-10 pt-4" aria-labelledby="cr-top">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="cr-top" className="text-[22px] font-extrabold text-ab-text">Top creators</h2><p className="text-[14px] text-ab-muted">Ranked by followers. Guide profiles are run by Alienbook and labeled.</p></div>
          <label className="flex items-center gap-2 text-[14px] font-semibold text-ab-text"><input type="checkbox" checked={realOnly} onChange={(e) => setRealOnly(e.target.checked)} className="h-5 w-5 accent-[var(--ab-accent)]" />Real beings only</label>
        </div>
        <div className="ab-noscroll mt-3 flex gap-2 overflow-x-auto pb-3" role="group" aria-label="Species">
          <button aria-pressed={!species} onClick={() => setSpecies(null)} className={chipCls(!species)}>All species</button>
          {DB_SPECIES.map((s) => <button key={s} aria-pressed={species === s} onClick={() => setSpecies(s)} className={chipCls(species === s)}>{SPECIES[speciesKeyFromName(s)]?.name ?? s}</button>)}
        </div>
        {q.loading && !q.data ? <div className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-48" />)}</div>
          : q.error ? <EmptyState tone="error" title="Creators didn't load" body={q.error} action="Try again" onAction={q.reload} />
          : !q.data?.length ? <p className="py-8 text-[15px] text-ab-muted">No beings match this filter yet.</p>
          : (
            <>
              <ol className="grid gap-3 @xl:grid-cols-2 @3xl:grid-cols-3">
                {q.data.map((c, i) => (
                  <li key={c.id}><Link href={`/profile/${c.handle}`} className="relative block rounded-2xl border border-ab-line bg-ab-surf p-5 text-center transition-colors hover:bg-ab-text/[0.04]">
                    <span className="absolute left-3 top-3 font-mono text-[12px] font-bold text-ab-muted">#{i + 1}</span>
                    {c.is_demo ? <span className="absolute right-3 top-3"><DemoBadge small /></span> : null}
                    <span className="mx-auto block h-16 w-16 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={c} size="lg" /></span>
                    <p className="mt-3 truncate text-[16px] font-bold text-ab-text">{c.display_name}</p>
                    <p className="truncate text-[13px] text-ab-muted">@{c.handle}{c.species ? ` · ${SPECIES[speciesKeyFromName(c.species)]?.name ?? c.species}` : ""}</p>
                    <p className="mt-3 text-[15px] font-bold text-ab-ink">{c.followers_count.toLocaleString("en-US")} {c.followers_count === 1 ? "follower" : "followers"}</p>
                    <p className="text-[12px] text-ab-muted">{c.posts_count.toLocaleString("en-US")} {c.posts_count === 1 ? "transmission" : "transmissions"}</p>
                  </Link></li>
                ))}
              </ol>
              {q.data.length >= limit ? <div className="mt-5 flex justify-center"><button onClick={() => setLimit(limit + 24)} className="h-11 rounded-full border border-ab-line2 px-7 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Show more</button></div> : null}
            </>
          )}
      </section>
    </main>
  );
}
