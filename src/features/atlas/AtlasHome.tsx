"use client";
// The Atlas hub: every lineage, the disclosure record, the archive and the road to 2027 in one place.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Archive, ArrowRight, BookOpen, Clock3, Hourglass, Search } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { SPECIES, SPECIES_FAMILIES, familyOf, type SpeciesFamily } from "@/features/species/species";
import { DOSSIERS } from "./dossiers";
import { TIMELINE } from "./timeline";
import { ARCHIVE } from "./archive";
import { LedgerBadge, LedgerLegend } from "./Ledger";
import { eventDate } from "./format";

function useCountdown(to: number) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  if (now === null) return null;
  const ms = Math.max(0, to - now);
  return { days: Math.floor(ms / 86_400_000), hours: Math.floor((ms / 3_600_000) % 24), past: ms === 0 };
}

export function AtlasHome() {
  const cd = useCountdown(Date.UTC(2027, 0, 1));
  const [q, setQ] = useState("");
  const [fam, setFam] = useState<SpeciesFamily | "all">("all");
  const list = useMemo(() => DOSSIERS.filter((d) => {
    if (fam !== "all" && familyOf(d.key) !== fam) return false;
    const s = q.trim().toLowerCase();
    return !s || SPECIES[d.key].name.toLowerCase().includes(s) || d.aka.some((a) => a.toLowerCase().includes(s)) || d.home.toLowerCase().includes(s);
  }), [q, fam]);
  const latest = TIMELINE.slice(-3).reverse();
  const sections = [
    { href: "/atlas/timeline", icon: Clock3, title: "The Record", body: `${TIMELINE.length} turning points from 1947 to this month`, tone: "from-sky-500/25" },
    { href: "/atlas/archive", icon: Archive, title: "The Archive", body: `${ARCHIVE.length} essential videos, files, hearings and films`, tone: "from-emerald-500/25" },
    { href: "/atlas/2027", icon: Hourglass, title: "Horizon 2027", body: "What's scheduled, what's claimed, how to prepare", tone: "from-violet-500/30" },
  ];
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="The Record" sub="Cases · Timeline · Lineages" />
      <section className="relative overflow-hidden border-b border-ab-line px-5 pb-7 pt-8 md:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.25),transparent_60%),radial-gradient(ellipse_at_bottom_right,rgba(16,185,129,0.18),transparent_55%)]" />
        <p className="relative text-[12px] font-bold uppercase tracking-[0.22em] text-ab-ink">Alienbook knowledge base</p>
        <h2 className="relative mt-2 max-w-[22ch] text-[32px] font-black leading-[1.05] text-ab-text md:text-[40px]">Everything we know, and how we know it.</h2>
        <p className="relative mt-3 max-w-[56ch] text-[15px] leading-6 text-ab-muted">The full disclosure record, the files and footage, the ancient sources and the road to 2027. Every line carries a ledger, so you always know if you’re reading a document, testimony, tradition or channelled teaching.</p>
        {cd ? (
          <Link href="/atlas/2027" className="relative mt-5 inline-flex items-center gap-4 rounded-2xl border border-ab-line2 bg-ab-bg/60 px-4 py-3 backdrop-blur hover:border-ab-accent">
            <span className="text-[30px] font-black tabular-nums leading-none text-ab-text">{cd.past ? "2027" : cd.days}</span>
            <span className="text-[13px] leading-4 text-ab-muted">{cd.past ? <>The year is here.<br />See what’s unfolding</> : <>days {cd.hours}h until 2027<br /><b className="text-ab-text">Prepare with Horizon 2027 →</b></>}</span>
          </Link>
        ) : <div className="mt-5 h-[58px]" />}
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
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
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
