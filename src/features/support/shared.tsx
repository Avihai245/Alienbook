import type { TicketCategory, TicketStatus } from "./types";

export const CATEGORIES: { key: TicketCategory; label: string; hint: string }[] = [
  { key: "account", label: "Account and sign-in", hint: "Email, password, two-factor authentication, handle, a suspended account" },
  { key: "safety", label: "Safety", hint: "Harassment, threats, impersonation, or a report you want to follow up on" },
  { key: "content", label: "Content", hint: "A transmission, reply, community or media that was hidden, removed or looks wrong" },
  { key: "billing_ads", label: "Ads and billing", hint: "Your business, campaigns, ad review or charges" },
  { key: "bug", label: "Something is broken", hint: "A page that fails to load, an error, something that behaves unexpectedly" },
  { key: "other", label: "Something else", hint: "Anything that doesn't fit the topics above" },
];
export const categoryLabel = (c: string) => CATEGORIES.find((x) => x.key === c)?.label ?? c;

/** Requester-facing wording for each status. */
export const STATUS_TEXT: Record<TicketStatus, { label: string; cls: string; help: string }> = {
  open: { label: "Waiting for support", cls: "bg-ab-text/[0.08] text-ab-text", help: "We have your message. A member of the support team will answer here." },
  pending: { label: "Waiting for you", cls: "bg-ab-accent/20 text-ab-ink", help: "Support answered and is waiting for your reply." },
  resolved: { label: "Resolved", cls: "bg-ab-accent/20 text-ab-ink", help: "Support marked this request as resolved." },
  closed: { label: "Closed", cls: "bg-ab-text/[0.08] text-ab-muted", help: "This request is closed." },
};

export function StatusChip({ status }: { status: TicketStatus }) {
  const s = STATUS_TEXT[status];
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[12px] font-bold ${s.cls}`}>{s.label}</span>;
}

export const fieldCls = "w-full rounded-xl border border-ab-line2 bg-transparent px-3 py-2.5 text-[15px] leading-5 text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-50";
export const primaryBtn = "inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50";
export const ghostBtn = "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.06] disabled:opacity-50";

export function fullDateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
