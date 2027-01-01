"use client";
// "Sky Now": tonight's moon, the next full and new moon and the next solstice or equinox, computed on the device,
// with a shortcut to host a gathering on the next full moon.
import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarPlus, MoonStar, Sparkles } from "lucide-react";
import { daysUntil, moonPhase, nextMoon, nextTurning } from "./sky";

/** A moon drawn from its illuminated fraction (terminator as an ellipse). */
export function MoonGlyph({ illumination, waxing, size = 64 }: { illumination: number; waxing: boolean; size?: number }) {
  const r = size / 2 - 2, c = size / 2;
  const k = 1 - 2 * illumination; // terminator ellipse x-radius factor: 1 (new) → -1 (full)
  const lit = waxing ? 1 : 0; // which limb is lit
  const path = `M ${c} ${c - r} A ${r} ${r} 0 0 ${lit} ${c} ${c + r} A ${Math.abs(k) * r} ${r} 0 0 ${k > 0 ? 1 - lit : lit} ${c} ${c - r} Z`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <defs><radialGradient id="moonlit" cx="45%" cy="40%" r="65%"><stop offset="0%" stopColor="#fffdf0" /><stop offset="100%" stopColor="#e9e4c9" /></radialGradient></defs>
      <circle cx={c} cy={c} r={r} fill="#1b1d2a" />
      <path d={path} fill="url(#moonlit)" style={{ filter: "drop-shadow(0 0 8px rgba(255,250,210,0.55))" }} />
    </svg>
  );
}

const fmt = (d: Date) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export function SkyNow({ compact = false }: { compact?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { setNow(new Date()); const t = setInterval(() => setNow(new Date()), 3_600_000); return () => clearInterval(t); }, []);
  if (!now) return <div className={`ab-skeleton rounded-2xl ${compact ? "h-[150px]" : "h-[190px]"}`} />;
  const south = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone.startsWith("Australia") || /Johannesburg|Buenos_Aires|Santiago|Auckland|Sao_Paulo/.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return false; } })();
  const m = moonPhase(now), full = nextMoon("full", now), nw = nextMoon("new", now), turn = nextTurning(now, south);
  const fullIso = new Date(full.getFullYear(), full.getMonth(), full.getDate(), 20, 0).toISOString();
  return (
    <section aria-labelledby="sky-h" className="overflow-hidden rounded-2xl border border-ab-line" style={{ background: "radial-gradient(ellipse at 85% 0%, rgba(211,248,43,0.12), transparent 55%), linear-gradient(160deg, #0b0d1a, #05060b)" }}>
      <div className="flex items-center gap-4 p-4">
        <div className="shrink-0 motion-safe:animate-[ab-float_6s_ease-in-out_infinite]"><MoonGlyph illumination={m.illumination} waxing={m.waxing} size={compact ? 56 : 72} /></div>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-ab-accent">Sky now</p>
          <h2 id="sky-h" className="text-[19px] font-extrabold leading-6 text-white">{m.name}</h2>
          <p className="text-[13px] text-white/65">{Math.round(m.illumination * 100)}% illuminated · day {Math.floor(m.age) + 1} of the cycle</p>
        </div>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 text-center">
        {[["Full moon", full], ["New moon", nw], [turn.name, turn.date]].map(([label, d]) => (
          <div key={label as string} className="flex min-w-0 flex-col px-1.5 py-3">
            <dt className="flex flex-1 items-center justify-center text-[11px] font-semibold uppercase leading-[14px] tracking-wide text-white/55">{label as string}</dt>
            <dd className="mt-0.5 text-[15px] font-extrabold text-white">{daysUntil(d as Date, now) === 0 ? "Today" : `${daysUntil(d as Date, now)} days`}</dd>
            <dd className="text-[11px] text-white/50">{fmt(d as Date)}</dd>
          </div>
        ))}
      </dl>
      {compact ? <Link href="/astrology" className="flex min-h-11 items-center justify-between gap-2 border-t border-white/10 px-4 py-3 text-[15px] font-bold text-white hover:bg-white/5 hover:text-white">See your real sky sign<MoonStar aria-hidden className="h-5 w-5 text-ab-accent" /></Link> : null}
      {!compact ? (
        <div className="flex flex-wrap gap-2 border-t border-white/10 p-3">
          <Link href={`/gatherings/new?title=${encodeURIComponent("Full Moon Circle")}&at=${encodeURIComponent(fullIso)}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent"><CalendarPlus className="h-4 w-4" />Host a full-moon gathering</Link>
          <Link href="/gatherings" className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-[13px] font-bold text-white hover:bg-white/10"><Sparkles className="h-4 w-4" />Upcoming gatherings</Link>
        </div>
      ) : null}
    </section>
  );
}
