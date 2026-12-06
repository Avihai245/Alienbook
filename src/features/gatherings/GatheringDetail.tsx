"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarDays, CalendarPlus, Check, Link2, MapPin, Share2, Star, Users, Video, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { CenterSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { MoonGlyph } from "@/features/sky/SkyNow";
import { moonPhase } from "@/features/sky/sky";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import type { AppError } from "@/lib/errors";
import { cancelGathering, getGathering, icsFor, rsvp, whenLabel, type Gathering } from "./api";

export function GatheringDetail({ id }: { id: string }) {
  const { user } = useAuth();
  const [g, setG] = useState<Gathering | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { getGathering(id).then(setG).catch(() => setG(null)); }, [id, user?.id]);
  if (g === undefined) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="Gathering" /><CenterSpinner /></main>;
  if (!g) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="Gathering" /><EmptyState title="This gathering doesn't exist" body="It may have been removed." action="All gatherings" href="/gatherings" /></main>;

  const url = typeof window !== "undefined" ? window.location.href : `https://alienbook.io/gatherings/${g.id}`;
  const m = moonPhase(new Date(g.starts_at));
  const color = g.species ? SPECIES[speciesKeyFromName(g.species)].badgeColor : "#d3f82b";
  const set = async (s: "going" | "interested" | null) => {
    if (!user) { window.location.href = `/auth?next=/gatherings/${g.id}`; return; }
    setBusy(true);
    try { const next = await rsvp(g.id, s); setG(next); toast(s === "going" ? "You're going ✦" : s === "interested" ? "Marked as interested" : "RSVP removed"); }
    catch (e) { toast.error("Couldn't update", (e as AppError).message); } finally { setBusy(false); }
  };
  const ics = () => { const blob = new Blob([icsFor(g, url)], { type: "text/calendar" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "alienbook-gathering.ics"; a.click(); URL.revokeObjectURL(a.href); };
  const share = async () => { try { if (navigator.share) await navigator.share({ title: g.title, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch { /* cancelled */ } };
  const btn = (on: boolean) => `inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-bold transition-colors disabled:opacity-50 ${on ? "bg-ab-accent text-ab-onaccent" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`;

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Gathering" />
      <div className="relative h-[260px] overflow-hidden" style={{ background: `radial-gradient(circle at 70% 30%, ${color}55, #05060b 70%)` }}>
        {g.species ? <div className="absolute inset-0 opacity-80"><LineagePhoto species={g.species} /></div> : <div className="absolute right-8 top-8"><MoonGlyph illumination={m.illumination} waxing={m.waxing} size={120} /></div>}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          {g.cancelled ? <span className="rounded-full bg-ab-danger px-2.5 py-0.5 text-[12px] font-bold text-white">Cancelled</span> : null}
          <h1 className="mt-1 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-white">{g.title}</h1>
          <p className="mt-1 flex items-center gap-2 text-[14px] text-white/80"><CalendarDays className="h-4 w-4" />{whenLabel(g.starts_at)} · {m.name}</p>
        </div>
      </div>
      <div className="space-y-5 px-5 py-5">
        {!g.cancelled ? (
          <div className="flex gap-2">
            <button disabled={busy || g.is_host} onClick={() => set(g.my_status === "going" ? null : "going")} className={btn(g.my_status === "going")}><Check className="h-4 w-4" />{g.is_host ? "You're hosting" : g.my_status === "going" ? "Going" : "I'm going"}</button>
            {!g.is_host ? <button disabled={busy} onClick={() => set(g.my_status === "interested" ? null : "interested")} className={btn(g.my_status === "interested")}><Star className="h-4 w-4" />Interested</button> : null}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button onClick={ics} className="inline-flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><CalendarPlus className="h-4 w-4" />Add to calendar</button>
          <button onClick={share} className="inline-flex h-10 items-center gap-2 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><Share2 className="h-4 w-4" />Share</button>
          {g.is_host && !g.cancelled ? <button onClick={() => setConfirm(true)} className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-bold text-ab-danger hover:bg-ab-danger/10"><X className="h-4 w-4" />Cancel gathering</button> : null}
        </div>
        <dl className="space-y-3 rounded-2xl border border-ab-line p-4 text-[15px]">
          <div className="flex gap-3"><dt className="sr-only">Where</dt>{g.mode === "online" ? <Video className="h-5 w-5 shrink-0 text-ab-ink" /> : <MapPin className="h-5 w-5 shrink-0 text-ab-ink" />}<dd className="text-ab-text">{g.mode === "online" ? "Online" : g.place ?? "In person"}</dd></div>
          {g.has_link ? <div className="flex gap-3"><dt className="sr-only">Join link</dt><Link2 className="h-5 w-5 shrink-0 text-ab-ink" /><dd>{g.link_url ? <a href={g.link_url} target="_blank" rel="noreferrer" className="font-bold text-ab-ink hover:underline">Join link</a> : <span className="text-ab-muted">The join link appears once you&apos;re going.</span>}</dd></div> : null}
          <div className="flex gap-3"><dt className="sr-only">Who</dt><Users className="h-5 w-5 shrink-0 text-ab-ink" /><dd className="text-ab-text">{g.going} going{g.interested ? ` · ${g.interested} interested` : ""}{g.capacity ? ` · ${g.capacity} spots` : ""}</dd></div>
        </dl>
        {g.description ? <p className="whitespace-pre-wrap break-words text-[16px] leading-7 text-ab-text2">{g.description}</p> : null}
        <section>
          <h2 className="mb-2 text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">Host</h2>
          <Link href={`/profile/${g.host.handle}`} className="flex items-center gap-3"><span className="h-11 w-11 overflow-hidden rounded-full"><BeingAvatar being={g.host} /></span><span><span className="block font-bold text-ab-text">{g.host.display_name}{g.host.is_demo ? " · Guide" : ""}</span><span className="text-[13px] text-ab-muted">@{g.host.handle}</span></span></Link>
        </section>
        {g.attendees.length ? (
          <section>
            <h2 className="mb-2 text-[13px] font-bold uppercase tracking-[0.14em] text-ab-muted">Going</h2>
            <div className="flex flex-wrap gap-2">{g.attendees.map((a) => <Link key={a.id} href={`/profile/${a.handle}`} title={a.display_name} className="h-10 w-10 overflow-hidden rounded-full"><BeingAvatar being={a} /></Link>)}</div>
          </section>
        ) : null}
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title="Cancel this gathering?" body="Everyone who joined is notified." confirmLabel="Cancel gathering" danger
        onConfirm={async () => { try { await cancelGathering(g.id); setG({ ...g, cancelled: true }); toast("Gathering cancelled"); } catch (e) { toast.error("Couldn't cancel", (e as AppError).message); } }} />
    </main>
  );
}
