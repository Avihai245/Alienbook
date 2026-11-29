"use client";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner } from "@/components/ui/Spinner";

/** Page frame for a settings sub-screen: back header, signed-in guard, readable content width. */
export function SettingsPage({ title, sub, children, guest }: { title: string; sub?: string; children: ReactNode; guest?: ReactNode }) {
  const { user, profile, loading } = useAuth();
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title={title} sub={sub} back />
      <div className="max-w-[720px] pb-16">
        {loading || (user && !profile) ? <CenterSpinner />
          : !user ? (guest ?? <EmptyState title="Sign in to change settings" body="Your settings are saved to your account and apply on every device." action="Sign in" href="/auth?next=/settings" />)
          : children}
      </div>
    </main>
  );
}

export function SectionTitle({ children, first, id }: { children: ReactNode; first?: boolean; id?: string }) {
  return <h2 id={id} className={`px-4 pb-2 pt-4 text-[20px] font-extrabold text-ab-text ${first ? "" : "mt-4 border-t border-ab-line"}`}>{children}</h2>;
}

export function Help({ children }: { children: ReactNode }) {
  return <p className="px-4 pb-2 text-[14px] leading-5 text-ab-muted">{children}</p>;
}

/** Design row: `flex items-center gap-4 px-4 py-3`, 20px muted icon, optional sub line and chevron. */
export function LinkRow({ href, icon: I, label, sub, danger }: { href: string; icon: LucideIcon; label: string; sub?: ReactNode; danger?: boolean }) {
  return (
    <Link href={href} className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <I className={`h-5 w-5 shrink-0 ${danger ? "text-ab-danger" : "text-ab-muted"}`} strokeWidth={1.75} />
      <span className="min-w-0 flex-1"><span className={`block text-[15px] ${danger ? "text-ab-danger" : "text-ab-text"}`}>{label}</span>{sub ? <span className="block text-[13px] text-ab-muted">{sub}</span> : null}</span>
      <ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" strokeWidth={2} />
    </Link>
  );
}

/** Accessible switch row. */
export function ToggleRow({ label, sub, checked, onChange, disabled }: { label: string; sub?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start gap-4 px-4 py-3">
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="block cursor-pointer text-[15px] text-ab-text">{label}</label>
        {sub ? <p id={`${id}-d`} className="mt-0.5 text-[13px] leading-[18px] text-ab-muted">{sub}</p> : null}
      </div>
      <button id={id} role="switch" aria-checked={checked} aria-describedby={sub ? `${id}-d` : undefined} disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? "bg-ab-accent" : "bg-ab-line2"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-all ${checked ? "left-[22px] bg-ab-onaccent" : "left-0.5 bg-ab-text"}`} />
      </button>
    </div>
  );
}

/** Radio choices rendered as rows. */
export function RadioRows<T extends string>({ label, value, options, onChange, disabled }: {
  label: string; value: T; options: { value: T; label: string; sub?: string }[]; onChange: (v: T) => void; disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="px-4 py-2" disabled={disabled}>
      <legend className="pb-1 text-[15px] font-bold text-ab-text">{label}</legend>
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-start gap-3 rounded-lg py-2">
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--ab-accent)]" />
          <span className="min-w-0"><span className="block text-[15px] text-ab-text">{o.label}</span>{o.sub ? <span className="block text-[13px] text-ab-muted">{o.sub}</span> : null}</span>
        </label>
      ))}
    </fieldset>
  );
}

export const input = "h-11 w-full rounded-md border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-60";
export const primaryBtn = "inline-flex h-10 items-center justify-center rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg transition-colors hover:bg-ab-text/85 disabled:opacity-50";
export const outlineBtn = "inline-flex h-10 items-center justify-center rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50";
export const dangerBtn = "inline-flex h-10 items-center justify-center rounded-full bg-ab-danger px-5 text-[15px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50";
