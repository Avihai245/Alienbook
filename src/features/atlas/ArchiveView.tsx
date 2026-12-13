"use client";
// The Archive: essential footage, files, hearings and films, each with what to watch for.
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Clapperboard, FileText, Film, Landmark, Radio } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { ARCHIVE } from "./archive";
import { LedgerBadge } from "./Ledger";
import type { ArchiveItem } from "./types";

const KINDS: { key: ArchiveItem["kind"] | "all"; label: string; icon: typeof Film }[] = [
  { key: "all", label: "Everything", icon: Radio }, { key: "portal", label: "Official portals", icon: Landmark }, { key: "video", label: "Military footage", icon: Clapperboard },
  { key: "hearing", label: "Hearings", icon: Landmark }, { key: "document", label: "Documents", icon: FileText }, { key: "film", label: "Documentaries", icon: Film },
];

export function ArchiveView() {
  const [kind, setKind] = useState<(typeof KINDS)[number]["key"]>("all");
  const items = ARCHIVE.filter((a) => kind === "all" || a.kind === kind);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="The Archive" sub="Footage, files, hearings and films" />
      <div className="-mx-0 flex gap-2 overflow-x-auto border-b border-ab-line px-4 py-3 [scrollbar-width:none]">
        {KINDS.map((k) => <button key={k.key} onClick={() => setKind(k.key)} aria-pressed={kind === k.key} className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold ${kind === k.key ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted"}`}><k.icon className="h-3.5 w-3.5" />{k.label}</button>)}
      </div>
      <ul className="grid gap-3 p-4 md:grid-cols-2 md:p-6">
        {items.map((a) => {
          const Icon = KINDS.find((k) => k.key === a.kind)?.icon ?? Film;
          return (
            <li key={a.id} className="flex flex-col rounded-2xl border border-ab-line p-4">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ab-accent/10 text-ab-ink"><Icon className="h-5 w-5" /></span>
                <div className="min-w-0">
                  <h2 className="text-[16px] font-extrabold leading-5 text-ab-text"><Link href={`/atlas/archive/${a.id}`} className="hover:underline">{a.title}</Link></h2>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-ab-muted">{a.year} · {a.where}<LedgerBadge kind={a.ledger} /></p>
                </div>
              </div>
              <p className="mt-3 text-[14px] leading-6 text-ab-text">{a.summary}</p>
              <p className="mt-2 rounded-xl bg-ab-surf p-3 text-[13px] leading-5 text-ab-muted"><b className="text-ab-text">What to watch for: </b>{a.watchFor}</p>
              <Link href={`/atlas/archive/${a.id}`} className="mt-3 inline-flex items-center gap-1.5 self-start text-[14px] font-bold text-ab-ink hover:underline">Read the full story<ArrowRight className="h-3.5 w-3.5" /></Link>
            </li>
          );
        })}
      </ul>
      <p className="px-6 pb-8 text-[13px] leading-5 text-ab-muted">Every entry has a full Alienbook write-up, with the official host cited at the end. We don’t re-upload footage. Saw something new from an official source? Add a Cosmic Note to the post that shares it.</p>
    </main>
  );
}
