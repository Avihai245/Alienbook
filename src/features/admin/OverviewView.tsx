"use client";
import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useAdmin } from "./AdminShell";
import { adminOverview } from "./api";
import { ColumnChart, LineChart, StackedColumns } from "./charts";
import type { ReactNode } from "react";
import { Card, Empty, ErrorBlock, Loading, Section, Stat, ago, fmtDate, fmtDateTime, nf, useAsync } from "./ui";
import type { AttentionRule, Overview } from "./types";

const NO_DATA = "No data recorded for this period";

function delta(now: number, prev: number) {
  const d = now - prev;
  return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${nf(Math.abs(d))} vs previous 7 days`;
}
export function money(cents: number | undefined, currency = "USD") {
  if (cents == null) return "—";
  try { return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100); } catch { return `${(cents / 100).toFixed(2)} ${currency}`; }
}

export function OverviewView() {
  const { data, error, reload } = useAsync<Overview>(() => adminOverview(), []);
  if (error) return <ErrorBlock error={error} onRetry={reload} />;
  if (!data) return <Loading rows={6} />;
  return <Body d={data} />;
}

function Body({ d }: { d: Overview }) {
  const { can, extras } = useAdmin();
  const w = d.week, s = d.safety, a = d.automation, e = d.errors;
  const link = (perm: Parameters<typeof can>[0], href: string) => (can(perm) ? href : null);
  const tracked = d.activity_tracking_started != null;
  const rate = w.active_days_7d > 0 ? Math.round((w.interactor_days_7d / w.active_days_7d) * 1000) / 10 : null;
  const openReports = s.open + s.reviewing;
  const restricted = s.suspended + s.banned + s.reduced_reach;
  const dauAny = d.series.some((x) => x.dau != null);
  const signupsAny = d.series.some((x) => x.signups > 0);
  const contentAny = d.series.some((x) => x.posts + x.replies > 0);
  const errorsAny = d.series.some((x) => x.errors > 0);

  return (
    <>
      <AttentionStrip rules={d.attention} />

      <Section title="Today" id="ov-today" sub={<>Real users only — demo profiles and test accounts are excluded. {fmtDate(d.today)} (UTC), counted from database rows.</>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          <Stat label="Active today" value={tracked ? nf(w.dau_today ?? 0) : "—"} href={link("growth", "/admin/growth")}
            sub={tracked ? `yesterday ${nf(w.dau_yesterday ?? 0)}` : "activity tracking has no data yet"} />
          <Stat label="Weekly active" value={nf(w.wau)} href={link("growth", "/admin/growth")} sub="distinct beings, last 7 days" />
          <Stat label="Monthly active" value={nf(w.mau)} href={link("growth", "/admin/growth")}
            sub={w.mau_partial && tracked ? `partial: tracked since ${fmtDate(d.activity_tracking_started, false)}` : "distinct beings, last 30 days"} />
          <Stat label="New signups (7 days)" value={nf(w.signups_7d)} href={link("users", "/admin/users?filter=real")} sub={`${nf(w.signups_today)} today · ${delta(w.signups_7d, w.signups_prev_7d)}`} />
          <Stat label="Posts and replies (7 days)" value={nf(w.posts_7d + w.replies_7d)} href={link("content", "/admin/content?filter=real")}
            sub={`${nf(w.posts_7d)} posts, ${nf(w.replies_7d)} replies · ${delta(w.posts_7d + w.replies_7d, w.posts_prev_7d + w.replies_prev_7d)}`} />
          <Stat label="Engagement rate (7 days)" value={rate == null ? "—" : `${rate}%`} href={link("growth", "/admin/growth")}
            sub={rate == null ? "needs tracked activity" : "share of daily active beings who posted, replied, reacted or followed"} />
          <Stat label="Open reports" value={nf(openReports)} tone={openReports ? "danger" : undefined} href={link("reports", "/admin/reports")}
            sub={openReports ? `oldest ${ago(s.oldest_open_at)}${s.p1 ? ` · ${nf(s.p1)} priority 1` : ""}${s.appeals_open ? ` · ${nf(s.appeals_open)} appeals` : ""}` : s.appeals_open ? `${nf(s.appeals_open)} open appeals` : "queue is clear"} />
          <Stat label="Restricted accounts" value={nf(restricted)} href={link("restrictions", "/admin/restrictions")}
            sub={`${nf(s.suspended)} suspended · ${nf(s.banned)} banned · ${nf(s.reduced_reach)} reduced reach`} />
          {extras.support ? (
            <Stat label="Open support tickets" value={nf(extras.support.open ?? null)} href={link("support", "/admin/support")}
              sub={[extras.support.unassigned != null ? `${nf(extras.support.unassigned)} unassigned` : null, extras.support.overdue ? `${nf(extras.support.overdue)} overdue` : null].filter(Boolean).join(" · ") || undefined} />
          ) : null}
          {extras.ads ? (
            <Stat label="Ad spend today" value={money(extras.ads.spend_today_cents, extras.ads.currency)} href={can("revenue") ? "/admin/revenue" : link("ads", "/admin/ads")}
              sub={[extras.ads.spend_7d_cents != null ? `${money(extras.ads.spend_7d_cents, extras.ads.currency)} in 7 days` : null,
                extras.ads.pending_review != null ? `${nf(extras.ads.pending_review)} awaiting review` : null,
                extras.ads.active_campaigns != null ? `${nf(extras.ads.active_campaigns)} active campaigns` : null].filter(Boolean).join(" · ") || undefined} />
          ) : null}
          <Stat label="Demo automation" value={a.demo_profiles === 0 ? "Off" : a.ok ? "Running" : "Stalled"} tone={a.demo_profiles > 0 && !a.ok ? "danger" : undefined} href={link("automation", "/admin/automation")}
            sub={a.demo_profiles === 0 ? "no demo profiles" : a.last_event_at ? `last demo row ${ago(a.last_event_at)} · alert after ${nf(a.max_gap_hours)} h` : "no demo row in the last 30 days"} />
          <Stat label="Client errors (24 h)" value={e.tracking_started ? nf(e.errors_24h) : "—"} href="/admin/health#errors"
            sub={e.tracking_started ? `${nf(e.users_24h)} beings affected · ${nf(e.prev_daily_avg)} per day before` : "no client events recorded yet"} />
        </div>
      </Section>

      <Section title="Last 30 days" id="ov-trends" sub="Real users, per UTC day.">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <ChartCard title="Daily active beings" note="Distinct beings with at least one tracked action per day.">
            {dauAny ? <LineChart data={d.series.map((x) => ({ day: x.day, n: x.dau }))} label="Daily active beings" unit="active" /> : <Empty title={NO_DATA} body="Activity days are recorded from the first tracked action; nothing is backfilled." />}
          </ChartCard>
          <ChartCard title="New signups">
            {signupsAny ? <ColumnChart data={d.series.map((x) => ({ day: x.day, n: x.signups }))} label="New signups per day" unit="signups" /> : <Empty title={NO_DATA} />}
          </ChartCard>
          <ChartCard title="Posts and replies">
            {contentAny ? <StackedColumns data={d.series.map((x) => ({ day: x.day, posts: x.posts, replies: x.replies }))} label="Posts and replies per day"
              keys={[{ key: "posts", label: "Posts", color: "var(--viz-real)" }, { key: "replies", label: "Replies", color: "var(--viz-test)" }]} height={170} /> : <Empty title={NO_DATA} body="No real user posted or replied in the last 30 days." />}
          </ChartCard>
          <ChartCard title="Client errors">
            {errorsAny ? <ColumnChart data={d.series.map((x) => ({ day: x.day, n: x.errors }))} label="Client errors per day" unit="errors" /> : <Empty title={NO_DATA} body="No client errors were reported." />}
          </ChartCard>
        </div>
      </Section>

      <p className="mt-6 text-[12px] leading-5 text-ab-muted">
        Population: {nf(d.population.real_users)} real users · {nf(d.population.demo_profiles)} demo profiles (automated, always labelled Demo) · {nf(d.population.test_accounts)} test accounts.
        Generated {fmtDateTime(d.generated_at)}.
      </p>
    </>
  );
}

function ChartCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Card className="min-w-0 p-4">
      <h3 className="text-[15px] font-bold text-ab-text">{title}</h3>
      {note ? <p className="text-[12px] text-ab-muted">{note}</p> : null}
      <div className="mt-2">{children}</div>
    </Card>
  );
}

export function AttentionStrip({ rules }: { rules: AttentionRule[] }) {
  if (rules.length === 0) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} aria-hidden />
        <p className="text-[14px] font-bold text-ab-text">Nothing unusual right now</p>
        <Link href="/admin/health" prefetch={false} className="ml-auto text-[13px] font-bold text-ab-ink hover:underline">See the rules</Link>
      </div>
    );
  }
  return (
    <section aria-label="Needs attention" className="rounded-2xl border border-ab-danger/40 bg-ab-danger/[0.06]">
      <div className="flex items-center gap-2 px-4 pt-3">
        <AlertTriangle className="h-5 w-5 shrink-0 text-ab-danger" strokeWidth={2} aria-hidden />
        <h2 className="text-[15px] font-bold text-ab-text">Needs attention ({rules.length})</h2>
        <Link href="/admin/health" prefetch={false} className="ml-auto text-[13px] font-bold text-ab-ink hover:underline">All rules</Link>
      </div>
      <ul className="mt-1 divide-y divide-ab-danger/20">
        {rules.map((r) => (
          <li key={r.key}>
            <Link href={r.href} prefetch={false} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-2.5 hover:bg-ab-text/[0.04]">
              <span className="text-[14px] font-bold text-ab-text">{r.label}</span>
              <span className="text-[13px] text-ab-muted">
                {r.value == null ? "no data" : nf(r.value)} {r.unit}{r.baseline != null ? ` · usual ${nf(r.baseline)}` : ""}
                {r.subjects.length ? ` · ${r.subjects.slice(0, 3).map((x) => x.label).join(", ")}${r.subjects.length > 3 ? "…" : ""}` : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
