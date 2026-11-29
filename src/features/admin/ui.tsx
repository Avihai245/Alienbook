"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, FlaskConical, X } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { Spinner } from "@/components/ui/Spinner";
import type { AccountStatus, MiniProfile, ModerationState, StaffRole } from "./types";

// ── formatting ───────────────────────────────────────────────────────
export const nf = (n: number | null | undefined) => (n == null ? "—" : Number(n).toLocaleString("en-US"));
export function fmtDate(iso: string | null | undefined, withYear = true) {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00Z" : iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";
}
export function ago(iso: string | null | undefined) {
  if (!iso) return "never";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 0) { const f = -s; return f < 3600 ? `in ${Math.max(1, Math.ceil(f / 60))}m` : f < 86400 ? `in ${Math.round(f / 3600)}h` : `in ${Math.round(f / 86400)}d`; }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(iso);
}
export const pct = (num: number, den: number) => (den > 0 ? `${Math.round((num / den) * 1000) / 10}%` : "—");
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

// ── layout ───────────────────────────────────────────────────────────
export function Section({ title, sub, actions, children, id }: { title: string; sub?: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id} className="mt-8 first:mt-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h2 id={id} className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text">{title}</h2>
          {sub ? <p className="mt-1 text-[13px] leading-4 text-ab-muted">{sub}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "", as: As = "div" }: { children: ReactNode; className?: string; as?: "div" | "li" | "article" }) {
  return <As className={`rounded-2xl border border-ab-line bg-ab-surf ${className}`}>{children}</As>;
}

/** A number with its label. With `href` the whole tile links to where staff act on it. */
export function Stat({ label, value, sub, tone, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "danger" | "accent"; href?: string | null }) {
  const body = (
    <>
      <p className="text-[13px] font-semibold leading-4 text-ab-muted">{label}</p>
      <p className={`mt-1.5 text-[26px] font-extrabold leading-8 tracking-[-0.02em] ${tone === "danger" ? "text-ab-danger" : tone === "accent" ? "text-ab-ink" : "text-ab-text"}`}>{value}</p>
      {sub ? <p className="mt-1 text-[12px] leading-4 text-ab-muted">{sub}</p> : null}
    </>
  );
  if (href) return <Link href={href} prefetch={false} className="block rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:border-ab-line2 hover:bg-ab-text/[0.04]">{body}</Link>;
  return <Card className="p-4">{body}</Card>;
}

export function Chips<T extends string>({ options, value, onChange, label, counts }: {
  options: { key: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; counts?: Partial<Record<T, number>>;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="ab-noscroll -mx-1 flex max-w-full gap-2 overflow-x-auto px-1 py-0.5">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.key)}
            className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-bold transition-colors ${on ? "border-ab-text bg-ab-text text-ab-bg" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>
            {o.label}
            {counts && counts[o.key] != null ? <span className={on ? "text-ab-bg/70" : "text-ab-muted"}>{nf(counts[o.key])}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export const inputCls = "h-10 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-50";
export const selectCls = "h-10 rounded-md border border-ab-line2 bg-ab-bg px-3 text-[14px] text-ab-text focus:border-ab-accent focus:outline-none";
export const btnPrimary = "inline-flex shrink-0 whitespace-nowrap h-9 items-center justify-center gap-1.5 rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50";
export const btnGhost = "inline-flex shrink-0 whitespace-nowrap h-9 items-center justify-center gap-1.5 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50";
export const btnDanger = "inline-flex shrink-0 whitespace-nowrap h-9 items-center justify-center gap-1.5 rounded-full bg-ab-danger px-4 text-[14px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50";

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-semibold text-ab-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[12px] leading-4 text-ab-muted">{hint}</span> : null}
    </label>
  );
}

// ── badges ───────────────────────────────────────────────────────────
const ROLE_LABEL: Record<StaffRole, string> = { super_admin: "Super admin", admin: "Admin", moderator: "Moderator", support: "Support", analyst: "Analyst" };
export const roleLabel = (r: string) => ROLE_LABEL[r as StaffRole] ?? r;

export function Pill({ children, tone = "muted", title }: { children: ReactNode; tone?: "muted" | "accent" | "danger" | "warn" | "solid"; title?: string }) {
  const cls = {
    muted: "bg-ab-text/[0.08] text-ab-muted",
    accent: "bg-ab-accent/15 text-ab-ink",
    danger: "bg-ab-danger/15 text-ab-danger",
    warn: "bg-[#f2a600]/15 text-ab-text",
    solid: "bg-ab-text text-ab-bg",
  }[tone];
  return <span title={title} className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 text-[11px] font-bold leading-[18px] ${cls}`}>{children}</span>;
}
export function RoleBadge({ role }: { role: string }) {
  return <Pill tone={role === "super_admin" || role === "admin" ? "accent" : "muted"}>{roleLabel(role)}</Pill>;
}
export function DemoBadge() {
  return <Pill title="Automated demo profile — not a real person"><Bot className="h-3 w-3" strokeWidth={2} />Demo</Pill>;
}
export function TestBadge() {
  return <Pill title="Internal test account — excluded from real-user metrics"><FlaskConical className="h-3 w-3" strokeWidth={2} />Test</Pill>;
}
export function StatusBadge({ status }: { status: AccountStatus | string }) {
  if (status === "active") return null;
  return <Pill tone={status === "banned" ? "danger" : "warn"}>{status === "suspended" ? "Suspended" : status === "banned" ? "Banned" : "Deactivated"}</Pill>;
}
export function StateBadge({ state, deleted }: { state: ModerationState | string; deleted?: boolean }) {
  return (
    <>
      {deleted ? <Pill>Deleted by author</Pill> : null}
      {state === "hidden" ? <Pill tone="warn">Hidden</Pill> : state === "removed" ? <Pill tone="danger">Removed</Pill> : null}
    </>
  );
}

export function Who({ p, link = true, size = 32 }: { p: MiniProfile | null | undefined; link?: boolean; size?: number }) {
  if (!p) return <span className="text-[14px] text-ab-muted">Deleted account</span>;
  const inner = (
    <span className="flex min-w-0 items-center gap-2.5">
      <span className="shrink-0 overflow-hidden rounded-full bg-ab-surf2" style={{ width: size, height: size }}><BeingAvatar being={p} /></span>
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[14px] font-bold leading-5 text-ab-text">{p.display_name}</span>
          {p.is_demo ? <DemoBadge /> : null}
          {p.is_test && !p.is_demo ? <TestBadge /> : null}
          <StatusBadge status={p.account_status} />
        </span>
        <span className="block truncate text-[13px] leading-4 text-ab-muted">@{p.handle}</span>
      </span>
    </span>
  );
  return link ? <Link href={`/admin/users/${p.id}`} className="min-w-0 rounded-lg hover:opacity-90">{inner}</Link> : inner;
}

// ── states ───────────────────────────────────────────────────────────
export function Loading({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="ab-skeleton h-14 w-full rounded-2xl" />)}
    </div>
  );
}
export function Empty({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-ab-line2 px-5 py-8 text-center">
      <p className="text-[15px] font-bold text-ab-text">{title}</p>
      {body ? <p className="mx-auto mt-1 max-w-[460px] text-[13px] leading-5 text-ab-muted">{body}</p> : null}
    </div>
  );
}
export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = (error as { message?: string })?.message ?? "Something went wrong.";
  return (
    <div role="alert" className="rounded-2xl border border-ab-danger/40 bg-ab-danger/[0.06] px-5 py-4">
      <p className="text-[15px] font-bold text-ab-text">Couldn&apos;t load this</p>
      <p className="mt-1 text-[13px] leading-5 text-ab-muted">{msg}</p>
      {onRetry ? <button onClick={onRetry} className={`${btnGhost} mt-3`}>Try again</button> : null}
    </div>
  );
}
export function NoAccess({ what }: { what: string }) {
  return <Empty title="Not available for your role" body={`Your staff role doesn't include ${what}. The database enforces this too — ask a super admin if you need access.`} />;
}

// ── data hook ────────────────────────────────────────────────────────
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

// ── drawer & dialogs ─────────────────────────────────────────────────
/** Side panel on desktop, full screen on mobile. */
export function Drawer({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>("button")?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); clearTimeout(t); document.body.style.overflow = ""; prev?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ab-muted/40" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="flex h-full w-full flex-col bg-ab-bg md:max-w-[640px] md:border-l md:border-ab-line">
        <div className="flex h-[53px] shrink-0 items-center gap-4 border-b border-ab-line px-4">
          <button onClick={onClose} aria-label="Close" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.1]"><X className="h-5 w-5" strokeWidth={2} /></button>
          <h2 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer ? <div className="shrink-0 border-t border-ab-line px-4 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

/** Confirmation with a reason (and optional extra fields). Calls onConfirm(reason); errors stay in the dialog. */
export function ReasonDialog({ open, onClose, title, body, confirmLabel, danger, reasonRequired, reasonLabel = "Reason (shown to the being and kept in the audit log)", children, onConfirm, confirmText, hideReason, disabled }: {
  open: boolean; onClose: () => void; title: string; body?: ReactNode; confirmLabel: string; danger?: boolean; reasonRequired?: boolean;
  reasonLabel?: string; children?: ReactNode; onConfirm: (reason: string) => Promise<void>; confirmText?: string; hideReason?: boolean; disabled?: boolean;
}) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setReason(""); setTyped(""); setErr(null); setBusy(false); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose, busy]);
  if (!open) return null;
  const blocked = busy || disabled || (!hideReason && reasonRequired && reason.trim().length < 3) || (confirmText != null && typed.trim().replace(/^@/, "").toLowerCase() !== confirmText.toLowerCase());
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ab-muted/40 px-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div role="alertdialog" aria-modal="true" aria-label={title} className="max-h-[90vh] w-full max-w-[440px] overflow-y-auto rounded-2xl bg-ab-bg p-6">
        <h2 className="text-[20px] font-bold leading-6 text-ab-text">{title}</h2>
        {body ? <div className="mt-2 text-[14px] leading-5 text-ab-muted">{body}</div> : null}
        <div className="mt-4 space-y-3">
          {children}
          {hideReason ? null : (
            <Field label={reasonLabel + (reasonRequired ? "" : " — optional")}>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} autoFocus
                className="w-full resize-y rounded-md border border-ab-line2 bg-transparent px-3 py-2 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
            </Field>
          )}
          {confirmText != null ? (
            <Field label={`Type ${confirmText} to confirm`}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputCls} autoComplete="off" spellCheck={false} />
            </Field>
          ) : null}
        </div>
        {err ? <p role="alert" className="mt-3 text-[13px] leading-5 text-ab-danger">{err}</p> : null}
        <div className="mt-5 flex flex-col gap-2">
          <button disabled={blocked} onClick={async () => {
            setBusy(true); setErr(null);
            try { await onConfirm(reason.trim()); onClose(); }
            catch (e) { setErr((e as { message?: string })?.message ?? "Something went wrong."); }
            finally { setBusy(false); }
          }} className={`h-11 w-full rounded-full text-[15px] font-bold transition-colors disabled:opacity-50 ${danger ? "bg-ab-danger text-white" : "bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover"}`}>
            {busy ? <Spinner size={5} label="Working" /> : confirmLabel}
          </button>
          <button disabled={busy} onClick={onClose} className="h-11 w-full rounded-full border border-ab-line2 text-[15px] font-bold text-ab-text">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export function NotesPanel({ notes, onAdd, canAdd }: { notes: { id: string; body: string; created_at: string; author: MiniProfile | null }[]; onAdd: (body: string) => Promise<void>; canAdd: boolean }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      {notes.length === 0 ? <p className="text-[13px] text-ab-muted">No staff notes yet.</p> : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-xl border border-ab-line px-3 py-2">
              <p className="whitespace-pre-wrap break-words text-[14px] leading-5 text-ab-text">{n.body}</p>
              <p className="mt-1 text-[12px] text-ab-muted">@{n.author?.handle ?? "deleted"} · {fmtDateTime(n.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
      {canAdd ? (
        <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={async (e) => {
          e.preventDefault(); if (!body.trim()) return;
          setBusy(true); setErr(null);
          try { await onAdd(body.trim()); setBody(""); } catch (x) { setErr((x as { message?: string })?.message ?? "Couldn't save the note."); } finally { setBusy(false); }
        }}>
          <label className="sr-only" htmlFor="admin-note">Add a staff note</label>
          <input id="admin-note" value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Add a staff note (visible to staff only)" className={inputCls} />
          <button disabled={busy || !body.trim()} className={btnGhost}>{busy ? "Saving…" : "Add note"}</button>
        </form>
      ) : null}
      {err ? <p role="alert" className="mt-2 text-[13px] text-ab-danger">{err}</p> : null}
    </div>
  );
}

export function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[12px] font-semibold text-ab-muted">{k}</dt>
          <dd className="break-words text-[14px] leading-5 text-ab-text">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ActionList({ items }: { items: { id: string; action: string; reason: string | null; created_at: string; actor: MiniProfile | null; target_type?: string; target_id?: string }[] }) {
  if (items.length === 0) return <p className="text-[13px] text-ab-muted">No moderation history.</p>;
  return (
    <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">
      {items.map((m) => (
        <li key={m.id} className="px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={/remove|ban/.test(m.action) ? "danger" : /hide|suspend/.test(m.action) ? "warn" : "muted"}>{m.action.replace(/_/g, " ")}</Pill>
            {m.target_type === "transmission" && m.target_id ? <Link href={`/admin/content?id=${m.target_id}`} className="text-[12px] font-semibold text-ab-ink hover:underline">transmission</Link> : null}
            <span className="text-[12px] text-ab-muted">{m.actor ? `@${m.actor.handle}` : "system"} · {fmtDateTime(m.created_at)}</span>
          </div>
          {m.reason ? <p className="mt-1 break-words text-[13px] leading-5 text-ab-text">{m.reason}</p> : null}
        </li>
      ))}
    </ul>
  );
}
