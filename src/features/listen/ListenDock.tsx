"use client";
// The small player that follows a listener around the site. It shows only away from the page being read, which has its
// own player.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, Pause, Play, RotateCcw, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { clock } from "./ListenCard";
import { usePlayer } from "@/features/creative/player";
import { pause, resume, seek, stop, useListen } from "./player";

/** Pages with their own controls along the bottom: one round button at the side there. */
const TIGHT = ["/messages", "/ali", "/beams", "/stories", "/create", "/studio", "/calls"];

export function ListenDock() {
  const s = useListen();
  const { user } = useAuth();
  const path = usePathname() || "/";
  const music = !!usePlayer().cur;
  if (!s.item || s.status === "idle" || path === s.item.href) return null;
  const playing = s.status === "playing", loading = s.status === "loading";
  if (music && !playing && !loading) return null;   // the music dock has the place; this one returns when it closes
  const icon = loading ? <Loader2 className="h-5 w-5 animate-spin" /> : playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />;
  const press = playing ? pause : resume, label = playing ? "Pause reading" : "Resume reading";
  if (TIGHT.some((p) => path === p || path.startsWith(`${p}/`))) return <button type="button" onClick={press} disabled={loading} aria-label={`${label}: ${s.item.title}`} className="fixed right-2 top-[calc(50%+52px)] z-[44] flex h-11 w-11 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent shadow-lg">{icon}</button>;
  return (
    <section aria-label="Now reading" className={`fixed left-3 right-[84px] z-[44] overflow-hidden rounded-2xl border border-ab-line2 bg-ab-bg/95 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl md:left-1/2 md:right-auto md:w-[420px] md:-translate-x-1/2 ${user ? "bottom-[calc(70px+env(safe-area-inset-bottom))] md:bottom-5" : "bottom-[calc(138px+env(safe-area-inset-bottom))] md:bottom-[92px]"}`}>
      <div className="flex items-center gap-1 p-2">
        <button type="button" onClick={press} disabled={loading} aria-label={label} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent">{icon}</button>
        <Link href={s.item.href} className="min-w-0 flex-1 px-2"><span className="block truncate text-[14px] font-bold leading-5 text-ab-text">{s.item.title}</span><span className="block truncate text-[12px] leading-4 text-ab-muted">{loading ? "Getting ready…" : `${s.item.from} · ${clock(Math.max(0, s.dur - s.t))} left`}</span></Link>
        <button type="button" onClick={() => seek(s.t - 15)} disabled={loading} aria-label="Back 15 seconds" className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08] sm:flex"><RotateCcw className="h-5 w-5" /></button>
        <button type="button" onClick={stop} aria-label="Stop reading" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" /></button>
      </div>
      <div aria-hidden className="h-[3px] bg-ab-line"><div className="h-full bg-ab-accent" style={{ width: `${s.dur ? Math.min(100, (s.t / s.dur) * 100) : 0}%` }} /></div>
    </section>
  );
}
