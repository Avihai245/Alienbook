"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { adminDashboard } from "./api";
import { ColumnChart, LineChart, StackedColumns } from "./charts";
import { Card, Chips, Empty, ErrorBlock, Field, Loading, Section, Stat, fmtDate, fmtDateTime, inputCls, isoDay, nf, pct, useAsync } from "./ui";
import type { Dashboard, Split, UserType } from "./types";

type RangeKey = "7" | "30" | "90" | "custom";
const RANGES: { key: RangeKey; label: string }[] = [{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }, { key: "90", label: "90 days" }, { key: "custom", label: "Custom" }];
const TYPES: { key: UserType; label: string }[] = [{ key: "real", label: "Real users" }, { key: "test", label: "Test accounts" }, { key: "demo", label: "Demo profiles" }, { key: "all", label: "Everyone" }];
const NO_DATA = "No data recorded for this period";

function daysAgo(n: number) { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return isoDay(d); }

export function DashboardView() {
  const [range, setRange] = useState<RangeKey>("30");
  const [type, setType] = useState<UserType>("real");
  const [custom, setCustom] = useState({ from: daysAgo(13), to: isoDay(new Date()) });
  const { from, to } = useMemo(() => range === "custom" ? custom : { from: daysAgo(Number(range) - 1), to: isoDay(new Date()) }, [range, custom]);
  const { data, error, loading, reload } = useAsync(() => adminDashboard(from, to, type), [from, to, type]);

  return (
    <div>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Chips label="Date range" options={RANGES} value={range} onChange={setRange} />
        <Chips label="User type" options={TYPES} value={type} onChange={setType} />
      </div>
      {range === "custom" ? (
        <div className="mt-3 grid max-w-[420px] grid-cols-2 gap-3">
          <Field label="From (UTC)"><input type="date" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} className={inputCls} /></Field>
          <Field label="To (UTC)"><input type="date" value={custom.to} min={custom.from} max={isoDay(new Date())} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} className={inputCls} /></Field>
        </div>
      ) : null}
      <p className="mt-3 text-[13px] text-ab-muted">
        {fmtDate(from)} – {fmtDate(to)} (UTC). Real users exclude demo profiles and test accounts. All numbers are counted from database rows; nothing is estimated or backfilled.
      </p>

      <div className="mt-5">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={6} /> : (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-busy={loading}>
            <DashboardBody d={data} />
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardBody({ d }: { d: Dashboard }) {
  const t = d.totals, a = d.activity, ut = d.range.user_type;
  const tracking = a.tracking_started;
  const lastDau = [...a.dau_series].reverse().find((x) => x.n != null)?.n ?? null;
  const signupsAny = d.signups.series.some((x) => (x.n ?? 0) > 0);
  const dauAny = a.dau_series.some((x) => x.n != null);
  const contentAny = d.content.series.some((x) => x.real + x.test + x.demo > 0);
  const typeLabel = TYPES.find((x) => x.key === ut)?.label.toLowerCase() ?? "users";

  return (
    <>
      <Section title="Population" sub="Current totals (not limited to the date range).">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Stat label="Real users" value={nf(t.real_users)} sub="not demo, not test" />
          <Stat label="Demo profiles" value={nf(t.demo_profiles)} sub="automated, labeled Demo" />
          <Stat label="Test accounts" value={nf(t.test_accounts)} />
          <Stat label="Staff" value={nf(t.staff)} />
          <Stat label="Suspended" value={nf(t.suspended)} sub={`${typeLabel}, active suspensions`} tone={t.suspended ? "danger" : undefined} />
          <Stat label="Banned" value={nf(t.banned)} sub={typeLabel} tone={t.banned ? "danger" : undefined} />
        </div>
      </Section>

      <Section title="Activity" sub={tracking ? `Daily activity tracking started ${fmtDate(tracking)} (UTC). Earlier days were not recorded and are not backfilled.` : "Daily activity tracking has not recorded any day yet."}>
        {!a.tracked_for_type ? (
          <Empty title="Not tracked for demo profiles" body="Demo profiles are automated and never write activity days, so DAU/MAU, engagement and retention only exist for real and test accounts." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="DAU (latest tracked day)" value={nf(lastDau)} />
              <Stat label="WAU" value={nf(a.wau)} sub={`7 days to ${fmtDate(d.range.to, false)}`} />
              <Stat label="MAU" value={nf(a.mau)} sub={a.mau_partial ? "partial: tracking began within the 30-day window" : `30 days to ${fmtDate(d.range.to, false)}`} />
              <Stat label="Active in range" value={nf(a.active_in_range)} sub={`${typeLabel} with ≥1 active day`} />
            </div>
            <Card className="mt-3 p-4">
              <h3 className="text-[15px] font-bold text-ab-text">Daily active {typeLabel}</h3>
              <p className="mb-2 text-[12px] text-ab-muted">Distinct beings with at least one tracked action (post, reply, reaction, follow, message, or app open) per UTC day.</p>
              {dauAny ? <LineChart data={a.dau_series} label={`Daily active ${typeLabel}`} unit="active" /> : <Empty title={NO_DATA} />}
            </Card>
          </>
        )}
      </Section>

      <Section title="Growth" sub="New profiles per UTC day for the selected user type.">
        <Card className="p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="text-[15px] font-bold text-ab-text">New signups</h3>
            <span className="text-[13px] text-ab-muted">{nf(d.signups.total)} in range</span>
          </div>
          {signupsAny ? <ColumnChart data={d.signups.series} label="New signups per day" unit="signups" /> : <Empty title={NO_DATA} body="No profiles of this type were created in the selected range." />}
        </Card>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Reactions per active being" value={d.engagement.reactions_per_active_user == null ? "—" : d.engagement.reactions_per_active_user.toFixed(2)}
            sub={d.engagement.active_users ? `${nf(d.engagement.reactions)} reactions ÷ ${nf(d.engagement.active_users)} active` : "needs tracked activity in range"} />
          <Retention label="D1 retention" r={d.retention.d1} n={1} />
          <Retention label="D7 retention" r={d.retention.d7} n={7} />
        </div>
      </Section>

      <Section title="Content" sub="Rows written in the range, split by who wrote them (author / actor is a demo profile, a test account, or a real being). Transmissions and follows count by insert time.">
        <Card className="p-4">
          <h3 className="mb-2 text-[15px] font-bold text-ab-text">Transmissions per day</h3>
          {contentAny ? (
            <StackedColumns data={d.content.series} label="Transmissions (posts and replies) per day by author type"
              keys={[{ key: "real", label: "Real", color: "var(--viz-real)" }, { key: "test", label: "Test", color: "var(--viz-test)" }, { key: "demo", label: "Demo", color: "var(--viz-demo)" }]} />
          ) : <Empty title={NO_DATA} />}
        </Card>
        <Card className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-[14px]">
            <caption className="sr-only">Content split by author type</caption>
            <thead><tr className="border-b border-ab-line text-[12px] text-ab-muted"><th scope="col" className="px-4 py-2 font-semibold">In range</th><th scope="col" className="px-4 py-2 text-right font-semibold">Real</th><th scope="col" className="px-4 py-2 text-right font-semibold">Test</th><th scope="col" className="px-4 py-2 text-right font-semibold">Demo</th></tr></thead>
            <tbody>
              {([["Posts", d.content.posts], ["Replies", d.content.replies], ["Reactions", d.content.reactions], ["Follows", d.content.follows]] as [string, Split][]).map(([k, v]) => (
                <tr key={k} className="border-b border-ab-line last:border-0">
                  <th scope="row" className="px-4 py-2 font-semibold text-ab-text">{k}</th>
                  <td className="px-4 py-2 text-right tabular-nums text-ab-text">{nf(v.real)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-ab-text">{nf(v.test)}</td>
                  <td className="px-4 py-2 text-right tabular-nums text-ab-text">{nf(v.demo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </Section>

      <Section title="Safety" actions={<Link href="/admin/reports" className="text-[14px] font-bold text-ab-ink hover:underline">Open queue</Link>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Open reports" value={nf(d.reports.open + d.reports.reviewing)} sub={`${nf(d.reports.reviewing)} in review`} tone={d.reports.open + d.reports.reviewing ? "danger" : undefined} />
          <Stat label="By priority" value={<span className="text-[20px]">P1 {nf(d.reports.p1)} · P2 {nf(d.reports.p2)} · P3 {nf(d.reports.p3)}</span>} />
          <Stat label="Filed / resolved in range" value={`${nf(d.reports.created_in_range)} / ${nf(d.reports.resolved_in_range)}`} />
          <Stat label="Open appeals" value={nf(d.reports.appeals_open)} />
        </div>
      </Section>

      <Section title="Reliability" sub={d.client_events.tracking_started ? `Client monitoring events recorded since ${fmtDateTime(d.client_events.tracking_started)}.` : "No client monitoring events have been recorded yet."}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <Card className="p-4">
            <h3 className="text-[15px] font-bold text-ab-text">Client errors</h3>
            <p className="mb-2 text-[12px] text-ab-muted">Grouped by error name. {nf(d.client_events.upload_failed)} failed uploads and {nf(d.client_events.realtime)} realtime issues in range.</p>
            {d.errors.length === 0 ? <Empty title={NO_DATA} body="No client errors were reported in this range." /> : (
              <ul className="divide-y divide-ab-line">
                {d.errors.map((e) => (
                  <li key={e.name} className="flex items-start justify-between gap-3 py-2">
                    <div className="min-w-0"><p className="break-words font-mono text-[13px] text-ab-text">{e.name}</p><p className="text-[12px] text-ab-muted">{nf(e.users)} beings · last {fmtDateTime(e.last_seen)}{e.paths?.length ? ` · ${e.paths.join(", ")}` : ""}</p></div>
                    <span className="shrink-0 text-[15px] font-bold tabular-nums text-ab-text">{nf(e.count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-4">
            <h3 className="text-[15px] font-bold text-ab-text">Web vitals (p75)</h3>
            <p className="mb-2 text-[12px] text-ab-muted">75th percentile of reported values. LCP/FCP/TTFB/INP in ms; CLS unitless.</p>
            {d.vitals.length === 0 ? <Empty title={NO_DATA} /> : (
              <table className="w-full text-left text-[14px]">
                <thead><tr className="text-[12px] text-ab-muted"><th scope="col" className="py-1 font-semibold">Metric</th><th scope="col" className="py-1 text-right font-semibold">p75</th><th scope="col" className="py-1 text-right font-semibold">Samples</th></tr></thead>
                <tbody>{d.vitals.map((v) => <tr key={v.name} className="border-t border-ab-line"><th scope="row" className="py-1.5 font-semibold text-ab-text">{v.name}</th><td className="py-1.5 text-right tabular-nums text-ab-text">{v.name === "CLS" ? v.p75.toFixed(3) : nf(Math.round(v.p75))}</td><td className="py-1.5 text-right tabular-nums text-ab-muted">{nf(v.n)}</td></tr>)}</tbody>
              </table>
            )}
          </Card>
        </div>
      </Section>
      <p className="mt-6 text-[12px] text-ab-muted">Generated {fmtDateTime(d.range.generated_at)}.</p>
    </>
  );
}

function Retention({ label, r, n }: { label: string; r: { cohort: number; retained: number }; n: number }) {
  return (
    <Stat label={label} value={r.cohort > 0 ? pct(r.retained, r.cohort) : "—"}
      sub={r.cohort > 0 ? `${nf(r.retained)} of ${nf(r.cohort)} signups active on day ${n}` : `No completed day-${n} cohort with tracked activity in range`} />
  );
}
