"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkyNow } from "@/features/sky/SkyNow";
import { getGatherings, type Gathering } from "./api";
import { GatheringCard } from "./GatheringCard";

const TABS = [["upcoming", "Upcoming"], ["mine", "Yours"], ["past", "Past"]] as const;

export function GatheringsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("upcoming");
  const [list, setList] = useState<Gathering[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setList(null); setErr(null); getGatherings(tab, 60).then(setList).catch((e) => setErr(e.message)); }, [tab, user?.id]);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Gatherings" sub="Circles, calls and meetups of every lineage" />
      <div className="space-y-5 px-4 pb-10 pt-2">
        <div className="relative overflow-hidden rounded-3xl border border-ab-line p-6" style={{ background: "radial-gradient(ellipse at 90% 10%, rgba(211,248,43,0.18), transparent 50%), radial-gradient(ellipse at 0% 100%, rgba(122,92,255,0.25), transparent 55%), #05060b" }}>
          <p className="text-[12px] font-bold uppercase tracking-[0.22em] text-ab-accent">Gather</p>
          <h1 className="mt-1 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-white">Meet your tribe in real time</h1>
          <p className="mt-1.5 max-w-[460px] text-[15px] leading-6 text-white/70">Host a meditation circle, a full-moon call or a meetup in your city. The join link is shared only with beings who are going.</p>
          <Link href={user ? "/gatherings/new" : "/auth?next=/gatherings/new"} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent"><CalendarPlus className="h-5 w-5" />Host a gathering</Link>
        </div>
        <SkyNow compact />
        <div role="tablist" className="flex gap-1 rounded-full border border-ab-line bg-ab-surf p-1">
          {TABS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} disabled={k === "mine" && !user} onClick={() => setTab(k)} className={`h-9 flex-1 rounded-full text-[14px] font-bold transition-colors disabled:opacity-40 ${tab === k ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`}>{l}</button>
          ))}
        </div>
        {err ? <EmptyState tone="error" title="Gatherings didn't load" body={err} />
          : list === null ? <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="ab-skeleton h-[110px] rounded-2xl" />)}</div>
          : list.length === 0 ? <EmptyState title={tab === "past" ? "No past gatherings yet" : tab === "mine" ? "You haven't joined any gatherings yet" : "No upcoming gatherings yet"} body="Be the first: host a circle for your lineage or for everyone." action="Host a gathering" href="/gatherings/new" />
          : <div className="grid gap-2 lg:grid-cols-2">{list.map((g) => <GatheringCard key={g.id} g={g} />)}</div>}
      </div>
    </main>
  );
}
