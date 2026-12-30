"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Info } from "lucide-react";

/** The design's sticky screen header (53px under the mobile top bar, 0 on desktop). */
export function ScreenHeader({ title, sub, right, children }: { title: string; sub?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/80 backdrop-blur-xl md:top-0">
      <div className="flex min-h-[53px] items-center justify-between gap-3 px-4 py-2">
        <div className="min-w-0"><h1 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h1>{sub ? <p className="text-[13px] text-ab-muted">{sub}</p> : null}</div>
        {right ? <div className="flex shrink-0 items-center gap-1.5">{right}</div> : null}
      </div>
      {children}
    </div>
  );
}

export type Tab<K extends string> = { key: K; label: string; badge?: number; icon?: ReactNode };

/** Standard tab bar: active tab bold, with an accent underline that slides to it. */
export function TabBar<K extends string>({ tabs, active, onPick, label }: { tabs: Tab<K>[]; active: K; onPick: (k: K) => void; label: string }) {
  const at = tabs.findIndex((t) => t.key === active);
  return (
    <div role="tablist" aria-label={label} className="relative flex">
      {tabs.map((t) => {
        const on = t.key === active;
        return (
          <button key={t.key} role="tab" aria-selected={on} onClick={() => onPick(t.key)}
            className={`relative flex h-[53px] min-w-0 flex-1 items-center justify-center gap-1.5 px-1 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${on ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
            {t.icon}<span className={t.icon ? "hidden truncate sm:inline" : "truncate"}>{t.label}</span>
            {t.badge ? <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ab-accent px-1 text-[11px] font-bold text-ab-onaccent">{t.badge > 99 ? "99+" : t.badge}</span> : null}
          </button>
        );
      })}
      {at >= 0 ? <span aria-hidden className="pointer-events-none absolute bottom-0 left-0 flex justify-center transition-transform duration-300 ease-[cubic-bezier(.3,.9,.3,1)] motion-reduce:transition-none" style={{ width: `${100 / tabs.length}%`, transform: `translateX(${at * 100}%)` }}><span className="h-1 w-14 rounded-full bg-ab-accent" /></span> : null}
    </div>
  );
}

/** Honest-state notice (feature off, not connected, coming soon). */
export function Notice({ title, children, tone = "info" }: { title: string; children?: ReactNode; tone?: "info" | "warn" }) {
  return (
    <div role="note" className={`flex gap-3 rounded-2xl border p-4 ${tone === "warn" ? "border-[#e6b84a]/50 bg-[#e6b84a]/10" : "border-ab-line bg-ab-surf"}`}>
      <Info className={`mt-0.5 h-5 w-5 shrink-0 ${tone === "warn" ? "text-[#e6b84a]" : "text-ab-ink"}`} strokeWidth={2} />
      <div className="min-w-0"><p className="text-[15px] font-bold leading-5 text-ab-text">{title}</p>{children ? <div className="mt-1 text-[14px] leading-5 text-ab-muted">{children}</div> : null}</div>
    </div>
  );
}

export function DemoBadge({ small }: { small?: boolean }) {
  return (
    <span title="Guide profile run by Alienbook, not a real person" className={`inline-flex shrink-0 items-center gap-0.5 rounded bg-ab-text/[0.08] font-bold text-ab-muted ${small ? "px-1 text-[11px] leading-4" : "px-1.5 py-0.5 text-[12px]"}`}>
      Guide
    </span>
  );
}

export function SignInPrompt({ title, body, next }: { title: string; body: string; next: string }) {
  return (
    <div className="mx-auto max-w-[420px] px-6 py-14 text-center">
      <p className="text-[28px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">{title}</p>
      <p className="mt-2 text-[15px] leading-6 text-ab-muted">{body}</p>
      <Link href={`/auth?next=${encodeURIComponent(next)}`} className="mt-5 inline-flex h-11 items-center rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Sign in</Link>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`ab-skeleton rounded-2xl ${className}`} />;
}

export const chipCls = (on: boolean) =>
  `h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors ${on ? "bg-ab-text text-ab-bg" : "bg-ab-surf2 text-ab-text2 hover:bg-ab-text/[0.08]"}`;
