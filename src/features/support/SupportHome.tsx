"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { ChevronDown, ChevronRight, Inbox, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { toAppError } from "@/lib/errors";
import { createTicket, myTickets } from "./api";
import { CATEGORIES, StatusChip, fieldCls, primaryBtn } from "./shared";
import type { MyTicketRow, TicketCategory, TicketContext } from "./types";

// Help topics. Each answer describes what the product does today and links to the screen that does it.
const TOPICS: { q: string; a: string; links: { href: string; label: string }[] }[] = [
  {
    q: "Change my email or password, or sign out other devices",
    a: "Settings → Account lets you change your email (you confirm it from the links we send) and your password, and sign out your other sessions. Signed-out devices lose access within about an hour.",
    links: [{ href: "/settings/account", label: "Account settings" }],
  },
  {
    q: "Turn on two-factor authentication",
    a: "Settings → Two-factor authentication adds an authenticator app to your account. If you lose the device with your authenticator app, open a request below under “Account and sign-in” — we verify ownership before removing it.",
    links: [{ href: "/settings/security", label: "Two-factor authentication" }],
  },
  {
    q: "Report something, or check a report I filed",
    a: "Use the ••• menu on a transmission, reply, profile, message or community and choose Report. Reports are confidential — the being you report is never told who reported them. The Safety page lists your reports and their status.",
    links: [{ href: "/safety", label: "Safety, reports and appeals" }],
  },
  {
    q: "Something of mine was hidden or removed, or my account was limited",
    a: "You can ask for a review. For a transmission, use “Request a review” on the notice shown on it. For an action on your account, start an appeal from the Safety page. A person reads every appeal.",
    links: [{ href: "/safety/appeal?type=profile", label: "Appeal an action on my account" }],
  },
  {
    q: "Control who sees my posts and who can message me",
    a: "Settings → Privacy and safety has the protected-account switch, who can reply and who can message you, and muted words. Mute and block lists live under Mute and block.",
    links: [{ href: "/settings/privacy", label: "Privacy and safety" }, { href: "/settings/blocked", label: "Mute and block" }],
  },
  {
    q: "Can support read my direct messages?",
    a: "No. Direct messages are end-to-end encrypted and staff cannot read them. If your request is about a conversation, describe what happened in your own words — include only the text you want us to see.",
    links: [],
  },
  {
    q: "Download my data or delete my account",
    a: "Settings → Your data gives you a JSON copy of what Alienbook stores about your account, and lets you delete the account. Deletion is immediate and can't be undone — we can't restore a deleted account.",
    links: [{ href: "/settings/data", label: "Your data" }],
  },
];

const TOPIC_PARAM: Record<string, TicketCategory> = {
  account: "account", correction: "content", safety: "safety", report: "safety", content: "content", post: "content",
  ads: "billing_ads", billing: "billing_ads", business: "billing_ads", bug: "bug", other: "other",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTEXT_LABEL: Record<keyof TicketContext, string> = {
  business_id: "Your business", campaign_id: "An ad campaign", transmission_id: "A transmission", report_id: "A report you filed", page: "Page",
};

function contextFromParams(sp: URLSearchParams): TicketContext {
  const ctx: TicketContext = {};
  const take = (param: string, key: "business_id" | "campaign_id" | "transmission_id" | "report_id") => {
    const v = sp.get(param); if (v && UUID.test(v)) ctx[key] = v.toLowerCase();
  };
  take("business", "business_id"); take("campaign", "campaign_id"); take("post", "transmission_id"); take("report", "report_id");
  const from = sp.get("from");
  if (from && /^\/[A-Za-z0-9/_.~%@?&=+:,#-]*$/.test(from) && !from.startsWith("//") && from.length <= 200) ctx.page = from;
  return ctx;
}

export function SupportHome() {
  const { user, loading } = useAuth();
  const sp = useSearchParams();
  const next = `/support${sp.toString() ? "?" + sp.toString() : ""}`;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Support" sub="Help topics and your requests" back />
      <div className="max-w-[760px] space-y-8 p-4 pb-24">
        {user ? <RecentRequests /> : null}
        <section aria-labelledby="topics-h">
          <h2 id="topics-h" className="text-[22px] font-extrabold text-ab-text">Help topics</h2>
          <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line">
            {TOPICS.map((t) => (
              <details key={t.q} className="group border-b border-ab-line last:border-0">
                <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[15px] font-bold text-ab-text transition-colors hover:bg-ab-text/[0.03] [&::-webkit-details-marker]:hidden">
                  {t.q}<ChevronDown className="h-5 w-5 shrink-0 text-ab-muted transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="px-4 pb-4">
                  <p className="text-[15px] leading-[22px] text-ab-muted">{t.a}</p>
                  {t.links.length ? (
                    <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
                      {t.links.map((l) => <Link key={l.href} href={l.href} className="inline-flex min-h-6 items-center gap-0.5 text-[15px] font-bold text-ab-ink hover:underline">{l.label}<ChevronRight className="h-4 w-4" aria-hidden /></Link>)}
                    </p>
                  ) : null}
                </div>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="contact-h" id="contact">
          <h2 id="contact-h" className="text-[22px] font-extrabold text-ab-text">Contact support</h2>
          {loading ? <div className="mt-4 flex justify-center py-8"><Spinner /></div> : user ? <ContactForm /> : (
            <div className="mt-3 rounded-2xl border border-ab-line bg-ab-surf p-5">
              <p className="text-[15px] leading-[22px] text-ab-text">Sign in to send a request to the support team and follow the answer.</p>
              <p className="mt-1 text-[14px] leading-5 text-ab-muted">Requests and replies live inside Alienbook, so we need to know which account to answer.</p>
              <Link href={`/auth?next=${encodeURIComponent(next)}`} className={`${primaryBtn} mt-4`}>Sign in</Link>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

function RecentRequests() {
  const [items, setItems] = useState<MyTicketRow[] | null>(null);
  useEffect(() => { myTickets("active", null, 3).then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  return (
    <section aria-labelledby="mine-h">
      <div className="flex items-end justify-between gap-3">
        <h2 id="mine-h" className="text-[22px] font-extrabold text-ab-text">Your requests</h2>
        <Link href="/support/tickets" className="inline-flex min-h-6 items-center gap-0.5 text-[15px] font-bold text-ab-ink hover:underline">See all<ChevronRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line">
        {items === null ? <div className="ab-skeleton h-[64px]" aria-hidden /> : items.length === 0 ? (
          <p className="flex items-center gap-3 px-4 py-5 text-[15px] text-ab-muted"><Inbox className="h-5 w-5 shrink-0" aria-hidden />No requests waiting. Earlier requests are under “See all”.</p>
        ) : (
          <ul>{items.map((t) => <TicketRow key={t.id} t={t} />)}</ul>
        )}
      </div>
    </section>
  );
}

export function TicketRow({ t }: { t: MyTicketRow }) {
  return (
    <li className="border-b border-ab-line last:border-0">
      <Link href={`/support/tickets/${t.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {t.unread ? <span className="h-2 w-2 shrink-0 rounded-full bg-ab-accent" role="img" aria-label="New reply" /> : null}
            <span className={`min-w-0 break-words text-[15px] text-ab-text ${t.unread ? "font-extrabold" : "font-bold"}`}>{t.subject}</span>
            <StatusChip status={t.status} />
          </div>
          {t.preview ? <p className="mt-0.5 line-clamp-1 break-words text-[14px] text-ab-muted">{t.preview.from === "support" ? "Support: " : "You: "}{t.preview.text}</p> : null}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" aria-hidden />
      </Link>
    </li>
  );
}

function ContactForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const ids = useId();
  const initial = useMemo(() => ({ category: TOPIC_PARAM[(sp.get("topic") ?? "").toLowerCase()] ?? "", context: contextFromParams(new URLSearchParams(sp.toString())) }), [sp]);
  const [category, setCategory] = useState<TicketCategory | "">(initial.category);
  const [context, setContext] = useState<TicketContext>(initial.context);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctxKeys = (Object.keys(context) as (keyof TicketContext)[]).filter((k) => context[k]);
  const valid = category !== "" && subject.trim().length >= 3 && body.trim().length >= 10;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true); setError(null);
    try {
      const t = await createTicket(category, subject, body, context);
      toast("Request sent", "We'll answer here in Alienbook.");
      router.push(`/support/tickets/${t.id}`);
    } catch (err) { setError(toAppError(err).message); setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-4" noValidate>
      <p className="text-[14px] leading-5 text-ab-muted">
        A member of the support team reads every request. Answers arrive here in Alienbook and you get a notification — email updates are not available yet, so check back under Your requests.
      </p>
      <div>
        <label htmlFor={`${ids}-cat`} className="mb-1 block text-[14px] font-bold text-ab-text">Topic</label>
        <select id={`${ids}-cat`} value={category} onChange={(e) => setCategory(e.target.value as TicketCategory | "")} required className={`${fieldCls} h-11 bg-ab-bg py-0`}>
          <option value="">Choose a topic…</option>
          {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        {category ? <p className="mt-1 text-[13px] leading-[18px] text-ab-muted">{CATEGORIES.find((c) => c.key === category)?.hint}</p> : null}
      </div>
      {ctxKeys.length ? (
        <div>
          <p className="mb-1 text-[14px] font-bold text-ab-text">This request is about</p>
          <ul className="flex flex-wrap gap-2">
            {ctxKeys.map((k) => (
              <li key={k} className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full bg-ab-surf2 pl-3 pr-1 text-[13px] font-semibold text-ab-text">
                <span className="truncate">{CONTEXT_LABEL[k]}{k === "page" ? `: ${context.page}` : ""}</span>
                <button type="button" onClick={() => setContext((c) => { const n = { ...c }; delete n[k]; return n; })} aria-label={`Remove “${CONTEXT_LABEL[k]}” from this request`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-ab-text/[0.1]"><X className="h-3.5 w-3.5" aria-hidden /></button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[13px] leading-[18px] text-ab-muted">Support sees a link to it, so you don&apos;t have to describe where it is.</p>
        </div>
      ) : null}
      <div>
        <label htmlFor={`${ids}-sub`} className="mb-1 block text-[14px] font-bold text-ab-text">Subject</label>
        <input id={`${ids}-sub`} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} required autoComplete="off" placeholder="One line that sums it up" className={`${fieldCls} h-11 py-0`} />
      </div>
      <div>
        <label htmlFor={`${ids}-body`} className="mb-1 block text-[14px] font-bold text-ab-text">What happened?</label>
        <textarea dir="auto" id={`${ids}-body`} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required rows={6} aria-describedby={`${ids}-body-h`}
          placeholder="What you were doing, what you expected and what happened instead" className={`${fieldCls} min-h-[140px] resize-y`} />
        <p id={`${ids}-body-h`} className="mt-1 flex justify-between gap-3 text-[13px] leading-[18px] text-ab-muted">
          <span>Plain text. Never include your password or a sign-in code — support will not ask for them.</span><span className="shrink-0 tabular-nums">{body.length}/5000</span>
        </p>
      </div>
      {error ? <p role="alert" className="rounded-xl border border-ab-danger/40 bg-ab-danger/10 px-3 py-2 text-[14px] leading-5 text-ab-danger">{error}</p> : null}
      <button type="submit" disabled={!valid || busy} className={primaryBtn}>{busy ? <Spinner size={5} /> : null}Send request</button>
    </form>
  );
}
