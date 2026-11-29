"use client";
import Link from "next/link";
import { useState } from "react";
import { useAdmin } from "./AdminShell";
import { adminAttention, adminHealth } from "./api";
import { ColumnChart } from "./charts";
import { Card, Chips, Empty, ErrorBlock, Loading, Pill, Section, Stat, btnGhost, fmtDateTime, nf, useAsync } from "./ui";
import type { AttentionRule } from "./types";

type RangeKey = "1" | "7" | "30";
const RANGES: { key: RangeKey; label: string }[] = [{ key: "1", label: "Today" }, { key: "7", label: "7 days" }, { key: "30", label: "30 days" }];
const NO_DATA = "No data recorded for this period";

export function HealthView() {
  const { can } = useAdmin();
  const att = useAsync(() => adminAttention(), []);
  const [range, setRange] = useState<RangeKey>("7");
  const h = useAsync(() => adminHealth(Number(range)), [range]);
  const firing = att.data?.rules.filter((r) => r.firing) ?? [];
  const quiet = att.data?.rules.filter((r) => !r.firing) ?? [];

  return (
    <div>
      <Section title="Attention" id="h-att"
        sub="Eight plain rules compare what is happening now with a recent baseline. Each shows its current value and the line it has to cross."
        actions={<>
          {can("settings") ? <Link href="/admin/settings" prefetch={false} className="text-[13px] font-bold text-ab-ink hover:underline">Thresholds: Settings → anomaly.*</Link> : null}
          <button onClick={() => void att.reload()} className={btnGhost} disabled={att.loading}>Check again</button>
        </>}>
        {att.error ? <ErrorBlock error={att.error} onRetry={att.reload} /> : !att.data ? <Loading rows={4} /> : (
          <>
            {firing.length === 0 ? <Empty title="Nothing unusual right now" body={`All ${att.data.rules.length} rules are below their thresholds. Checked ${fmtDateTime(att.data.generated_at)}.`} /> : (
              <ul className="space-y-2">{firing.map((r) => <Rule key={r.key} r={r} />)}</ul>
            )}
            <details className="mt-3" open={firing.length === 0 ? undefined : false}>
              <summary className="cursor-pointer text-[13px] font-bold text-ab-muted hover:text-ab-text">Quiet rules ({quiet.length})</summary>
              <ul className="mt-2 space-y-2">{quiet.map((r) => <Rule key={r.key} r={r} />)}</ul>
            </details>
          </>
        )}
      </Section>

      <Section title="Faults" id="errors" sub="Errors, failed uploads and realtime problems reported by the app in beings' browsers, and page speed."
        actions={<Chips label="Fault range" options={RANGES} value={range} onChange={setRange} />}>
        {h.error ? <ErrorBlock error={h.error} onRetry={h.reload} /> : !h.data ? <Loading rows={4} /> : (
          <div className={h.loading ? "opacity-60" : ""} aria-busy={h.loading}>
            {!h.data.totals.tracking_started ? <Empty title="No client events recorded yet" body="The app reports errors and web vitals from real sessions; none has arrived." /> : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Stat label="Client errors" value={nf(h.data.totals.errors)} sub={`${nf(h.data.totals.error_users)} signed-in beings affected`} tone={h.data.totals.errors ? "danger" : undefined} />
                  <Stat label="Failed uploads" value={nf(h.data.totals.upload_failed)} />
                  <Stat label="Realtime problems" value={nf(h.data.totals.realtime)} />
                  <Stat label="Web vital samples" value={nf(h.data.totals.web_vitals)} />
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <Card className="min-w-0 p-4">
                    <h3 className="mb-2 text-[15px] font-bold text-ab-text">Client errors per day</h3>
                    {h.data.totals.errors ? <ColumnChart data={h.data.error_series} label="Client errors per day" unit="errors" /> : <Empty title={NO_DATA} body="No client errors were reported in this range." />}
                  </Card>
                  <Card className="min-w-0 p-4">
                    <h3 className="text-[15px] font-bold text-ab-text">Web vitals (p75)</h3>
                    <p className="mb-2 text-[12px] text-ab-muted">75th percentile of reported values. LCP, FCP, TTFB and INP in ms; CLS has no unit.</p>
                    {h.data.vitals.length === 0 ? <Empty title={NO_DATA} /> : (
                      <table className="w-full text-left text-[14px]">
                        <thead><tr className="text-[12px] text-ab-muted"><th scope="col" className="py-1 font-semibold">Metric</th><th scope="col" className="py-1 text-right font-semibold">p75</th><th scope="col" className="py-1 text-right font-semibold">Samples</th></tr></thead>
                        <tbody>{h.data.vitals.map((v) => <tr key={v.name} className="border-t border-ab-line"><th scope="row" className="py-1.5 font-semibold text-ab-text">{v.name}</th><td className="py-1.5 text-right tabular-nums text-ab-text">{v.name === "CLS" ? v.p75.toFixed(3) : nf(Math.round(v.p75))}</td><td className="py-1.5 text-right tabular-nums text-ab-muted">{nf(v.n)}</td></tr>)}</tbody>
                      </table>
                    )}
                  </Card>
                </div>
                <Card className="mt-3 p-4">
                  <h3 className="text-[15px] font-bold text-ab-text">Errors by name</h3>
                  {h.data.errors.length === 0 ? <p className="mt-2 text-[13px] text-ab-muted">No client errors in this range.</p> : (
                    <ul className="mt-1 divide-y divide-ab-line">
                      {h.data.errors.map((e) => (
                        <li key={e.name} className="flex items-start justify-between gap-3 py-2">
                          <div className="min-w-0"><p className="break-words font-mono text-[13px] text-ab-text">{e.name}</p><p className="break-words text-[12px] text-ab-muted">{nf(e.users)} beings · last {fmtDateTime(e.last_seen)}{e.paths?.length ? ` · ${e.paths.join(", ")}` : ""}</p></div>
                          <span className="shrink-0 text-[15px] font-bold tabular-nums text-ab-text">{nf(e.count)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}

function Rule({ r }: { r: AttentionRule }) {
  return (
    <Card as="li" className={`p-4 ${r.firing ? "border-ab-danger/50" : ""}`}>
      <div id={r.key} className="flex scroll-mt-40 flex-wrap items-center gap-2">
        <Pill tone={r.firing ? "danger" : "muted"}>{r.firing ? (r.severity === "high" ? "Firing · high" : "Firing") : "Quiet"}</Pill>
        <h3 className="text-[15px] font-bold text-ab-text">{r.label}</h3>
        {r.firing ? <Link href={r.href} prefetch={false} className="ml-auto text-[13px] font-bold text-ab-ink hover:underline">Open</Link> : null}
      </div>
      <p className="mt-1.5 text-[14px] text-ab-text">
        <span className="font-bold tabular-nums">{r.value == null ? "no data" : nf(r.value)}</span> <span className="text-ab-muted">{r.unit}</span>
        {r.baseline != null ? <span className="text-ab-muted"> · usual {nf(r.baseline)}</span> : null}
        {r.threshold != null ? <span className="text-ab-muted"> · threshold {nf(r.threshold)}</span> : null}
      </p>
      <p className="mt-1 text-[12px] leading-4 text-ab-muted">{r.explain}</p>
      {r.subjects.length ? (
        <ul className="mt-2 divide-y divide-ab-line rounded-xl border border-ab-line">
          {r.subjects.map((s, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-[13px]">
              {s.href ? <Link href={s.href} prefetch={false} className="min-w-0 break-words font-bold text-ab-ink hover:underline">{s.label}</Link> : <span className="min-w-0 break-words font-bold text-ab-text">{s.label}</span>}
              <span className="text-ab-muted">{s.note ?? nf(s.n)}</span>
            </li>
          ))}
        </ul>
      ) : r.subjects_hidden ? <p className="mt-2 text-[12px] text-ab-muted">The accounts involved are visible to roles with access to Users.</p> : null}
    </Card>
  );
}
