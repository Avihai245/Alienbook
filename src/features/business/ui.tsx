"use client";
import Link from "next/link";
import { cloneElement, isValidElement, useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Delivery } from "./api";

// ── formatting ───────────────────────────────────────────────────────
/** Cents → "$12.34". Delivery accrues in fractions of a cent, so tiny non-zero amounts show as "<$0.01". */
export function money(cents: number | null | undefined, currency = "usd") {
  if (cents == null) return "—";
  const n = Number(cents);
  const sym = currency.toLowerCase() === "usd" ? "$" : currency.toUpperCase() + " ";
  if (n !== 0 && Math.abs(n) < 1) return `${n < 0 ? "-" : ""}<${sym}0.01`;
  return `${n < 0 ? "-" : ""}${sym}${(Math.abs(n) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
export const nf = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("en-US"));
/** "1 click", "2 clicks". */
export const count = (n: number | null | undefined, word: string) => `${nf(n)} ${word}${Number(n) === 1 ? "" : "s"}`;
export const pct = (num: number, den: number) => (den > 0 ? `${(Math.round((num / den) * 10000) / 100).toFixed(2)}%` : "—");
export function fmtDay(iso: string | null | undefined, withYear = true) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";
}
export const monthLabel = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export const errText = (e: unknown) => (e as { message?: string })?.message ?? "Something went wrong.";

// ── building blocks ──────────────────────────────────────────────────
export const inputCls = "h-11 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-50";
export const selectCls = "h-11 rounded-md border border-ab-line2 bg-ab-bg px-3 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none disabled:opacity-50";
export const btnPrimary = "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50";
export const btnGhost = "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50";
export const btnDanger = "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ab-danger/50 px-4 text-[14px] font-bold text-ab-danger transition-colors hover:bg-ab-danger/10 disabled:opacity-50";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-ab-line bg-ab-surf ${className}`}>{children}</div>;
}
export function Section({ title, sub, actions, children }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-8 first:mt-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text">{title}</h2>
          {sub ? <p className="mt-1 text-[13px] leading-[18px] text-ab-muted">{sub}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
export function Stat({ label, value, sub, href }: { label: string; value: ReactNode; sub?: ReactNode; href?: string }) {
  const inner = (
    <>
      <p className="text-[13px] font-semibold leading-4 text-ab-muted">{label}</p>
      <p className="mt-1.5 truncate text-[24px] font-extrabold leading-8 tracking-[-0.02em] text-ab-text">{value}</p>
      {sub ? <p className="mt-1 text-[12px] leading-4 text-ab-muted">{sub}</p> : null}
    </>
  );
  return href ? <Link href={href} className="block rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:bg-ab-text/[0.04]">{inner}</Link> : <Card className="p-4">{inner}</Card>;
}
/** Label + control. The label names only the control (hint/error are linked with aria-describedby), so the
 *  accessible name stays "Role", not "Role Advertiser" or "Link https:// address…". */
export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: ReactNode; error?: string | null }) {
  const uid = useId();
  const child = isValidElement<{ id?: string; "aria-describedby"?: string }>(children) && ["input", "select", "textarea"].includes(children.type as string) ? children : null;
  const id = child?.props.id ?? `f${uid}`;
  const note = error || hint ? `${id}-note` : undefined;
  const control = child ? cloneElement(child, { id, "aria-describedby": [child.props["aria-describedby"], note].filter(Boolean).join(" ") || undefined }) : children;
  return (
    <div className="block">
      <label htmlFor={child ? id : undefined} className="mb-1 block text-[13px] font-semibold text-ab-muted">{label}</label>
      {control}
      {error ? <span id={note} role="alert" className="mt-1 block text-[12px] leading-4 text-ab-danger">{error}</span> : hint ? <span id={note} className="mt-1 block text-[12px] leading-4 text-ab-muted">{hint}</span> : null}
    </div>
  );
}
export function Pill({ children, tone = "muted", title }: { children: ReactNode; tone?: "muted" | "accent" | "danger" | "warn" | "info"; title?: string }) {
  const cls = {
    muted: "bg-ab-text/[0.08] text-ab-muted", accent: "bg-ab-accent/15 text-ab-ink", danger: "bg-ab-danger/15 text-ab-danger",
    warn: "bg-[#f2a600]/15 text-ab-text", info: "bg-[#338ced]/15 text-ab-text",
  }[tone];
  return <span title={title} className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 text-[12px] font-bold leading-5 ${cls}`}>{children}</span>;
}
export function Banner({ tone = "info", title, children, action }: { tone?: "info" | "warn" | "danger"; title: string; children?: ReactNode; action?: ReactNode }) {
  const cls = tone === "danger" ? "border-ab-danger/40 bg-ab-danger/[0.06]" : tone === "warn" ? "border-[#f2a600]/50 bg-[#f2a600]/10" : "border-ab-line bg-ab-surf";
  return (
    <div role="note" className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border px-4 py-3 ${cls}`}>
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="text-[14px] font-bold leading-5 text-ab-text">{title}</p>
        {children ? <div className="mt-0.5 text-[13px] leading-[18px] text-ab-muted">{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
export function Loading({ rows = 3 }: { rows?: number }) {
  return <div aria-busy="true" aria-label="Loading" className="space-y-2">{Array.from({ length: rows }).map((_, i) => <div key={i} className="ab-skeleton h-16 w-full rounded-2xl" />)}</div>;
}
export function Empty({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-ab-line2 px-5 py-9 text-center">
      <p className="text-[15px] font-bold text-ab-text">{title}</p>
      {body ? <p className="mx-auto mt-1 max-w-[460px] text-[13px] leading-5 text-ab-muted">{body}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-ab-danger/40 bg-ab-danger/[0.06] px-5 py-4">
      <p className="text-[15px] font-bold text-ab-text">Couldn&apos;t load this</p>
      <p className="mt-1 text-[13px] leading-5 text-ab-muted">{errText(error)}</p>
      {onRetry ? <button onClick={onRetry} className={`${btnGhost} mt-3`}>Try again</button> : null}
    </div>
  );
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true); setError(null);
    try { const d = await run(); if (id === seq.current) setData(d); }
    catch (e) { if (id === seq.current) setError(e); }
    finally { if (id === seq.current) setLoading(false); }
  }, [run]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, error, loading, reload };
}

// ── campaign delivery state (computed by the database; one explanation each) ──
export const DELIVERY: Record<Delivery, { label: string; tone: "muted" | "accent" | "danger" | "warn" | "info"; why: string }> = {
  draft: { label: "Draft", tone: "muted", why: "Not submitted yet." },
  in_review: { label: "In review", tone: "info", why: "Waiting for Alienbook to review the ad." },
  rejected: { label: "Not approved", tone: "danger", why: "No ad in this campaign is approved. Edit the ad to send it back to review." },
  no_ads: { label: "No ads", tone: "warn", why: "Add an ad to this campaign." },
  scheduled: { label: "Scheduled", tone: "info", why: "Approved; starts on its start date." },
  delivering: { label: "Delivering", tone: "accent", why: "Approved, funded and inside its schedule." },
  not_serving: { label: "Ready · delivery off", tone: "info", why: "Approved and funded. Sponsored delivery is currently switched off for all of Alienbook." },
  paused: { label: "Paused", tone: "muted", why: "Paused by your team." },
  no_funds: { label: "No funds", tone: "warn", why: "The prepaid balance is used up." },
  spend_cap: { label: "Spend cap reached", tone: "warn", why: "The account spend cap is reached. Raise or remove it in Billing." },
  daily_budget: { label: "Daily budget spent", tone: "info", why: "Today's budget is spent. Delivery continues tomorrow (UTC)." },
  completed: { label: "Completed", tone: "muted", why: "The end date passed or the total budget is spent." },
  ended: { label: "Ended", tone: "muted", why: "Ended by your team." },
  business_suspended: { label: "Business suspended", tone: "danger", why: "This business is suspended from advertising." },
  business_closed: { label: "Business closed", tone: "danger", why: "This business is closed." },
};
export function DeliveryPill({ d }: { d: Delivery }) {
  const m = DELIVERY[d] ?? DELIVERY.draft;
  return <Pill tone={m.tone} title={m.why}>{m.label}</Pill>;
}
export const REVIEW: Record<string, { label: string; tone: "muted" | "accent" | "danger" | "info" }> = {
  draft: { label: "Draft", tone: "muted" }, pending: { label: "In review", tone: "info" }, approved: { label: "Approved", tone: "accent" }, rejected: { label: "Not approved", tone: "danger" },
};

/** CSV download of rows that are already on screen (real data only). */
export function downloadCsv(filename: string, head: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
  const blob = new Blob([[head, ...rows].map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
