"use client";
// One lineage dossier: origin story, where they are said to be now, activation signs, the sceptic's view and sources.
import Link from "next/link";
import { ExternalLink, Eye, MapPin, MessageSquareQuote, Orbit, Sparkles, Telescope, Users } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { SPECIES, SPECIES_FAMILIES, familyOf, type SpeciesKey } from "@/features/species/species";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { useRouter } from "next/navigation";
import { DOSSIERS, dossierFor } from "./dossiers";
import { LedgerBadge } from "./Ledger";
import { ReadMarker } from "@/features/learn/LearnBlocks";

function Block({ icon: Icon, title, children, ledger }: { icon: typeof Eye; title: string; children: React.ReactNode; ledger?: Parameters<typeof LedgerBadge>[0]["kind"] }) {
  return (
    <section className="border-b border-ab-line px-5 py-5 md:px-8">
      <h2 className="flex flex-wrap items-center gap-2 text-[13px] font-bold uppercase tracking-[0.16em] text-ab-muted"><Icon className="h-4 w-4 text-ab-ink" />{title}{ledger ? <LedgerBadge kind={ledger} /> : null}</h2>
      <div className="mt-2 text-[16px] leading-7 text-ab-text">{children}</div>
    </section>
  );
}

export function DossierView({ speciesKey }: { speciesKey: SpeciesKey }) {
  const d = dossierFor(speciesKey);
  const { user } = useAuth();
  const router = useRouter();
  if (!d) return null;
  const s = SPECIES[d.key];
  const fam = SPECIES_FAMILIES.find((f) => f.key === familyOf(d.key));
  const kin = (fam?.members ?? []).filter((k) => k !== d.key).slice(0, 4);
  const i = DOSSIERS.findIndex((x) => x.key === d.key);
  const next = DOSSIERS[(i + 1) % DOSSIERS.length];
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title={s.name} sub="Atlas dossier" />
      <div className="relative border-b border-ab-line md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="relative aspect-[4/5] max-h-[560px] w-full overflow-hidden bg-ab-surf md:aspect-auto md:h-full md:max-h-none md:min-h-[440px]">
          <LineagePhoto species={d.key} alt={`${s.name}: a generated portrait`} />
          <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/80 backdrop-blur">AI-generated portrait</span>
        </div>
        <div className="flex flex-col justify-end px-5 py-6 md:px-8">
          <p className="text-[12px] font-bold uppercase tracking-[0.2em]" style={{ color: s.badgeColor }}>{fam?.name}</p>
          <h1 className="mt-1 text-[36px] font-black leading-none text-ab-text md:text-[44px]">{s.name}</h1>
          <p className="mt-2 text-[14px] text-ab-muted">Also called {d.aka.join(", ")}</p>
          <p className="mt-4 text-[16px] leading-7 text-ab-text">{s.description}</p>
          <div className="mt-5 rounded-2xl border border-ab-line p-4">
            <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wide text-ab-muted"><MapPin className="h-3.5 w-3.5" />Home in the tradition</p>
            <p className="mt-1 text-[15px] font-semibold text-ab-text">{d.home}</p>
            {d.homeFact ? <p className="mt-2 flex gap-2 text-[14px] leading-5 text-ab-muted"><LedgerBadge kind="documented" className="mt-0.5" />{d.homeFact}</p> : null}
          </div>
        </div>
      </div>
      <Block icon={Telescope} title="How they entered the conversation">{d.firstSeen}</Block>
      <Block icon={Orbit} title="Their story">{d.story.map((p, k) => <p key={k} className={k ? "mt-3" : ""}>{p}</p>)}</Block>
      <Block icon={Eye} title="As described" ledger="testimony">{d.appearance}</Block>
      <Block icon={MapPin} title="Where they are said to be now" ledger="tradition">{d.whereNow}</Block>
      <Block icon={Users} title="Among us?" ledger="tradition">{d.amongUs}</Block>
      <Block icon={Sparkles} title="Signs of activation, as the tradition tells it" ledger="tradition">
        <ul className="space-y-1.5">{d.activation.map((a) => <li key={a} className="flex gap-2"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: s.badgeColor }} />{a}</li>)}</ul>
        <p className="mt-3 text-[13px] leading-5 text-ab-muted">These are signs as the tradition describes them, not a test. Resonance is something to explore with curiosity, never something you have to prove.</p>
      </Block>
      <Block icon={MessageSquareQuote} title="The sceptic's view">{d.skeptic}</Block>
      <section className="border-b border-ab-line px-5 py-5 md:px-8">
        <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-ab-muted">Sources</h2>
        <ul className="mt-2 space-y-2">{d.sources.map((src) => (
          <li key={src.label} className="flex flex-wrap items-center gap-2 text-[14px] text-ab-text">
            <LedgerBadge kind={src.kind} />
            {src.url ? <a href={src.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold hover:underline">{src.label}<ExternalLink className="h-3 w-3" /></a> : <span className="font-semibold">{src.label}</span>}
            {src.year ? <span className="text-ab-muted">· {src.year}</span> : null}
          </li>
        ))}</ul>
      </section>
      <section className="border-b border-ab-line bg-ab-accent/[0.06] px-5 py-6 md:px-8">
        <p className="text-[12px] font-bold uppercase tracking-[0.16em] text-ab-ink">Question to carry</p>
        <p className="mt-1 text-[20px] font-bold leading-7 text-ab-text">{d.question}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => user ? compose.open({ text: `${d.question}\n\n#${s.name.replace(/\s+/g, "")} via the Atlas` }) : router.push(`/auth?next=/atlas/${d.key}`)} className="h-10 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent">Answer in a transmission</button>
          <Link href={`/avatar?species=${d.key}`} className="flex h-10 items-center rounded-full border border-ab-line2 px-5 text-[14px] font-bold text-ab-text">Become {s.name}</Link>
        </div>
      </section>
      {kin.length ? (
        <section className="px-5 py-5 md:px-8">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-ab-muted">Kindred lineages</h2>
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{kin.map((k) => (
            <li key={k}><Link href={`/atlas/${k}`} className="block overflow-hidden rounded-xl border border-ab-line hover:border-ab-accent"><span className="block aspect-square overflow-hidden"><LineagePhoto species={k} /></span><span className="block px-2.5 py-2 text-[14px] font-bold text-ab-text">{SPECIES[k].name}</span></Link></li>
          ))}</ul>
        </section>
      ) : null}
      <Link href={`/atlas/${next.key}`} className="flex items-center justify-between px-5 py-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.03] md:px-8"><span className="text-ab-muted">Next dossier</span>{SPECIES[next.key].name} →</Link>
    <ReadMarker refKey={`atlas:${speciesKey}`} />
    </main>
  );
}
