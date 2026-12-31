"use client";
// The Atlas hub: every lineage, the disclosure record, the archive and the road to 2027 in one place.
import Link from "next/link";
import { useMemo, useState } from "react";
import { Archive, ArrowRight, BookOpen, Clock3, Hourglass, Search } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { SPECIES, SPECIES_FAMILIES, familyOf, type SpeciesFamily } from "@/features/species/species";
import { DOSSIERS } from "./dossiers";
import { TIMELINE } from "./timeline";
import { ARCHIVE } from "./archive";
import { LedgerBadge, LedgerLegend } from "./Ledger";
import { eventDate } from "./format";
import { RecordGalaxy } from "./RecordGalaxy";

export function AtlasHome() {
  const [q, setQ] = useState("");
  const [fam, setFam] = useState<SpeciesFamily | "all">("all");
  const list = useMemo(() => DOSSIERS.filter((d) => {
    if (fam !== "all" && familyOf(d.key) !== fam) return false;
    const s = q.trim().toLowerCase();
    return !s || SPECIES[d.key].name.toLowerCase().includes(s) || d.aka.some((a) => a.toLowerCase().includes(s)) || d.home.toLowerCase().includes(s);
  }), [q, fam]);
  const latest = TIMELINE.slice(-3).reverse();
  const sections = [
    { href: "/atlas/timeline", icon: Clock3, title: "Timeline", body: `All ${TIMELINE.length} entries in order, from ${TIMELINE[0].year} to this year`, tone: "from-ab-accent/20" },
    { href: "/atlas/archive", icon: Archive, title: "The Archive", body: `${ARCHIVE.length} essential videos, files, hearings and films`, tone: "from-ab-accent/20" },
    { href: "/atlas/2027", icon: Hourglass, title: "Horizon 2027", body: "What's scheduled, what's claimed, how to prepare", tone: "from-ab-accent/20" },
  ];
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="The Record" sub="Cases · Timeline · Lineages" />
      <section className="border-b border-ab-line bg-[#030504]">
        <h2 className="px-5 pt-6 text-[34px] leading-[36px] text-white sm:px-8 md:text-[44px] md:leading-[46px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.035em" }}>Everything we know, and how we know it.</h2>
        <p className="mt-2 max-w-[62ch] px-5 text-[16px] leading-6 text-white/75 sm:px-8">Every light is an entry. Its colour says what it rests on: a record, a witness or a tradition.</p>
        <RecordGalaxy className="mt-4" />
        <div className="flex flex-wrap gap-2 px-5 pb-6 sm:px-8">
          <Link href="/atlas/topics" className="inline-flex h-11 items-center rounded-full bg-[#d3f82b] px-5 text-[15px] font-bold text-black hover:bg-[#c2e620] hover:text-black">Browse by topic</Link>
          <Link href="/atlas/readings" className="inline-flex h-11 items-center rounded-full border border-white/35 px-5 text-[15px] font-bold text-white hover:bg-white/10 hover:text-white">The Reading Room</Link>
          <Link href="/atlas/tracker" className="inline-flex h-11 items-center rounded-full border border-white/35 px-5 text-[15px] font-bold text-white hover:bg-white/10 hover:text-white">Disclosure Tracker</Link>
          <Link href="/answers" className="inline-flex h-11 items-center rounded-full border border-white/35 px-5 text-[15px] font-bold text-white hover:bg-white/10 hover:text-white">Common questions</Link>
          <Link href="/open-record" className="inline-flex h-11 items-center rounded-full border border-white/35 px-5 text-[15px] font-bold text-white hover:bg-white/10 hover:text-white">Download the Record</Link>
          <Link href="/atlas/2027" className="inline-flex h-11 items-center rounded-full border border-white/35 px-5 text-[15px] font-bold text-white hover:bg-white/10 hover:text-white">2027 Watch</Link>
        </div>
      </section>

      <section className="grid gap-3 border-b border-ab-line p-4 sm:grid-cols-3 md:p-6">
        {sections.map((s) => (
          <Link key={s.href} href={s.href} className={`group rounded-2xl border border-ab-line bg-gradient-to-br ${s.tone} to-transparent p-4 transition-colors hover:border-ab-accent`}>
            <s.icon className="h-6 w-6 text-ab-ink" />
            <p className="mt-3 text-[17px] font-extrabold text-ab-text">{s.title}</p>
            <p className="mt-1 text-[13px] leading-5 text-ab-muted">{s.body}</p>
            <ArrowRight className="mt-2 h-4 w-4 text-ab-muted transition-transform group-hover:translate-x-1" />
          </Link>
        ))}
      </section>

      <section className="border-b border-ab-line p-4 md:p-6">
        <div className="flex items-end justify-between gap-3"><h2 className="text-[20px] font-extrabold text-ab-text">Latest on the record</h2><Link href="/atlas/timeline" className="text-[14px] font-bold text-ab-ink hover:underline">Full timeline</Link></div>
        <ol className="mt-3 space-y-2">{latest.map((e) => (
          <li key={e.date + e.title} className="rounded-xl border border-ab-line p-3">
            <div className="flex flex-wrap items-center gap-2"><time className="text-[12px] font-bold text-ab-muted">{eventDate(e.date)}</time><LedgerBadge kind={e.kind} /></div>
            <p className="mt-1 text-[15px] font-bold text-ab-text">{e.title}</p>
            <p className="mt-0.5 line-clamp-2 text-[14px] leading-5 text-ab-muted">{e.body}</p>
          </li>
        ))}</ol>
      </section>

      <section className="p-4 md:p-6">
        <div className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-ab-ink" /><h2 className="text-[20px] font-extrabold text-ab-text">Claims and traditions</h2><span className="text-[14px] text-ab-muted">· {DOSSIERS.length} dossiers</span></div>
        <label className="mt-3 flex h-11 items-center gap-2 rounded-full border border-ab-line2 px-4 focus-within:border-ab-accent">
          <Search className="h-4 w-4 text-ab-muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lineages, names, star systems" aria-label="Search lineages" className="h-full w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
        </label>
        <div role="tablist" aria-label="Families" className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {[{ key: "all" as const, name: "All" }, ...SPECIES_FAMILIES].map((f) => (
            <button key={f.key} role="tab" aria-selected={fam === f.key} onClick={() => setFam(f.key)} className={`h-8 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${fam === f.key ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted hover:text-ab-text"}`}>{f.name}</button>
          ))}
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {list.map((d) => (
            <li key={d.key}>
              <Link href={`/atlas/${d.key}`} className="group flex h-full flex-col gap-1 rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:border-ab-accent/60">
                <p className="text-[16px] font-bold leading-5 text-ab-text">{SPECIES[d.key].name}</p>
                <p className="line-clamp-2 text-[13px] leading-5 text-ab-muted">{d.home}</p>
                <p className="mt-auto pt-2 text-[12px] font-semibold text-ab-ink">Read the dossier</p>
              </Link>
            </li>
          ))}
        </ul>
        {!list.length ? <p className="py-10 text-center text-[15px] text-ab-muted">No lineage matches that search.</p> : null}
        <div className="mt-8 rounded-2xl border border-ab-line p-4"><p className="mb-3 text-[14px] font-bold text-ab-text">How to read the Record</p><LedgerLegend /></div>
      </section>
    </main>
  );
}
