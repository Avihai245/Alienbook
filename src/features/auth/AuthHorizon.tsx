"use client";
// The sign-in page's left side: a planet's horizon in Alienbook lime, the brand line, and a live readout built only
// from real data (briefs written in the last 24 hours, tonight's moon computed on the device, the next full moon).
import { useEffect, useState } from "react";
import { AlienbookWordmark } from "@/components/brand/AlienbookWordmark";
import { supabase } from "@/lib/supabase/client";
import { moonPhase, nextMoon } from "@/features/sky/sky";

const mono = "font-mono text-[11px] font-medium uppercase tracking-[0.12em]";

/** Briefs the newsroom finished in the last 24 hours (null while loading or offline). */
function useBriefsToday(): number | null {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    const since = new Date(Date.now() - 86_400_000).toISOString();
    Promise.resolve(supabase().from("briefs").select("ref", { count: "exact", head: true }).eq("kind", "wire").gte("created_at", since))
      .then(({ count }) => { if (on) setN(count ?? null); }, () => {});
    return () => { on = false; };
  }, []);
  return n;
}

export function Telemetry({ compact = false }: { compact?: boolean }) {
  const briefs = useBriefsToday();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const m = now ? moonPhase(now) : null;
  const full = now ? nextMoon("full", now) : null;
  const rows: [string, string][] = [
    ["The Wire", briefs === null ? "…" : `${briefs} ${briefs === 1 ? "brief" : "briefs"} in 24 h`],
    ["Sources", "8 languages · every 30 min"],
    ["Moon", m ? `${m.name} · ${Math.round(m.illumination * 100)}%` : "…"],
    ["Next full moon", full ? full.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "…"],
  ];
  return (
    <div className={`relative border border-white/10 bg-black/40 backdrop-blur-sm ${compact ? "px-3 py-2.5" : "px-4 py-3.5"}`}>
      {/* corner ticks */}
      <span aria-hidden className="absolute -left-px -top-px h-2.5 w-2.5 border-l border-t border-ab-accent" />
      <span aria-hidden className="absolute -right-px -top-px h-2.5 w-2.5 border-r border-t border-ab-accent" />
      <span aria-hidden className="absolute -bottom-px -left-px h-2.5 w-2.5 border-b border-l border-ab-accent" />
      <span aria-hidden className="absolute -bottom-px -right-px h-2.5 w-2.5 border-b border-r border-ab-accent" />
      <p className={`${mono} flex items-center gap-2 text-ab-accent`}>
        <span className="relative flex h-2 w-2"><span className="absolute inset-0 rounded-full bg-ab-accent motion-safe:animate-[ab-pulse-ring_2s_ease-out_infinite]" /><span className="relative h-2 w-2 rounded-full bg-ab-accent" /></span>
        Live
      </p>
      <dl className={`mt-2 grid ${compact ? "grid-cols-2 gap-x-4 gap-y-1.5" : "gap-2"}`}>
        {rows.map(([k, v]) => (
          <div key={k} className={compact ? "min-w-0" : "flex items-baseline justify-between gap-6"}>
            <dt className={`${mono} text-white/45`}>{k}</dt>
            <dd className={`truncate font-mono text-[13px] text-white/90 ${compact ? "" : "text-right"}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function AuthHorizon() {
  return (
    <aside className="relative hidden overflow-hidden border-r border-ab-line bg-black lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12">
      {/* perspective grid fading into the dark */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] opacity-40 [mask-image:linear-gradient(to_top,black,transparent)]"
        style={{ backgroundImage: "linear-gradient(rgba(211,248,43,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(211,248,43,0.18) 1px, transparent 1px)", backgroundSize: "56px 56px", transform: "perspective(600px) rotateX(60deg)", transformOrigin: "bottom" }} />
      {/* the planet's rim */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[62%] h-[1400px] w-[1400px] -translate-x-1/2 rounded-full"
        style={{ background: "radial-gradient(circle at 50% 0%, rgba(211,248,43,0.22), rgba(211,248,43,0.04) 18%, transparent 40%)", boxShadow: "0 -1px 0 rgba(211,248,43,0.75), 0 -24px 80px rgba(211,248,43,0.18)" }} />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full border border-dashed border-white/[0.06] motion-safe:animate-[ab-orbit_120s_linear_infinite]" />

      <div className="relative"><AlienbookWordmark size={56} /></div>

      <div className="relative">
        <h2 className="max-w-[560px] text-[56px] font-extrabold leading-[1.0] tracking-[-0.045em] text-white" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>
          Tomorrow arrives as evidence.<br /><span className="text-ab-accent">We keep the record.</span>
        </h2>
        <p className="mt-5 max-w-[480px] text-[17px] leading-7 text-white/70">
          Disclosure, ancient records and the night sky, read worldwide every 30 minutes and written in plain words. What is documented kept apart from what is claimed. Every source open.
        </p>
      </div>

      <div className="relative max-w-[440px]"><Telemetry /></div>
    </aside>
  );
}
