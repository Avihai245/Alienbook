"use client";
import Link from "next/link";
import { CalendarDays, MapPin, Video } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import { MoonGlyph } from "@/features/sky/SkyNow";
import { moonPhase } from "@/features/sky/sky";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { whenLabel, type Gathering } from "./api";

export function GatheringCard({ g, compact = false }: { g: Gathering; compact?: boolean }) {
  const start = new Date(g.starts_at);
  const m = moonPhase(start);
  const color = g.species ? SPECIES[speciesKeyFromName(g.species)].badgeColor : "#d3f82b";
  return (
    <Link href={`/gatherings/${g.id}`} className="group flex min-w-0 overflow-hidden rounded-2xl border border-ab-line bg-ab-surf transition-colors hover:border-ab-accent">
      <div className={`relative shrink-0 overflow-hidden ${compact ? "w-20" : "w-28 sm:w-36"}`} style={{ background: `radial-gradient(circle at 50% 40%, ${color}55, #07080f 70%)` }}>
        {g.species ? <div className="absolute inset-0 opacity-90 transition-transform duration-700 group-hover:scale-105"><LineagePhoto species={g.species} /></div>
          : <div className="absolute inset-0 flex items-center justify-center"><MoonGlyph illumination={m.illumination} waxing={m.waxing} size={compact ? 44 : 60} /></div>}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 pb-1.5 pt-6 text-center">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">{start.toLocaleDateString(undefined, { month: "short" })}</p>
          <p className="text-[22px] font-extrabold leading-6 text-white">{start.getDate()}</p>
        </div>
      </div>
      <div className="min-w-0 flex-1 p-3">
        <p className="line-clamp-2 text-[15px] font-bold leading-5 text-ab-text">{g.cancelled ? "Cancelled · " : ""}{g.title}</p>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ab-muted"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{whenLabel(g.starts_at)}</p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-ab-muted">{g.mode === "online" ? <><Video className="h-3.5 w-3.5 shrink-0" />Online</> : <><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{g.place ?? "In person"}</span></>}</p>
        {!compact ? (
          <div className="mt-2 flex items-center gap-2">
            <span className="flex -space-x-2">{g.attendees.slice(0, 4).map((a) => <span key={a.id} className="h-6 w-6 overflow-hidden rounded-full border-2 border-ab-surf"><BeingAvatar being={a} /></span>)}</span>
            <span className="text-[12px] font-semibold text-ab-text2">{g.going} going{g.interested ? ` · ${g.interested} interested` : ""}</span>
            {g.my_status ? <span className="ml-auto rounded-full bg-ab-accent/15 px-2 py-0.5 text-[11px] font-bold text-ab-ink">{g.my_status === "going" ? "You're going" : "Interested"}</span> : null}
          </div>
        ) : <p className="mt-1 text-[12px] font-semibold text-ab-text2">{g.going} going</p>}
      </div>
    </Link>
  );
}
