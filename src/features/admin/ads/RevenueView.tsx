"use client";
import { useState } from "react";
import { count, money } from "@/features/business/ui";
import { ColumnChart } from "../charts";
import { revenue, type AdsAdminError } from "./api";
import { Card, Empty, ErrorBlock, Field, fmtDate, fmtDateTime, inputCls, isoDay, Loading, nf, NoAccess, pct, Pill, Section, Stat, TestBadge, useAsync } from "../ui";

export function RevenueView() {
  const [to, setTo] = useState(() => isoDay(new Date()));
  const [from, setFrom] = useState(() => isoDay(new Date(Date.now() - 29 * 864e5)));
  const [test, setTest] = useState(false);
  const q = useAsync(() => revenue(from || null, to || null, test), [from, to, test]);
  if (q.error) return (q.error as AdsAdminError).denied ? <NoAccess what="ad revenue" /> : <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  const r = q.data;
  const spend = r ? r.series.reduce((s, d) => s + Number(d.spend_cents), 0) : 0;
  const impressions = r ? r.series.reduce((s, d) => s + d.impressions, 0) : 0;
  const clicks = r ? r.series.reduce((s, d) => s + d.clicks, 0) : 0;
  return (
    <>
      <Section title="Ad revenue" sub="Delivery charged to advertisers' prepaid balances, from the daily rollup and the append-only ledger (UTC)."
        actions={<>
          <Field label="From"><input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
          <Field label="To"><input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
          <label className="flex h-10 items-center gap-2 text-[13px] font-semibold text-ab-text"><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} className="h-4 w-4 accent-[var(--ab-accent)]" />Include test businesses</label>
        </>}>
        {!r ? <Loading /> : (
          <>
            {!r.payment_provider_connected ? <Card className="mb-3 px-4 py-3 text-[13px] leading-[18px] text-ab-muted"><span className="font-bold text-ab-text">No payment provider is connected.</span> Balances are funded only by staff credits, so the figures below are delivery charged against granted credit — not cash collected.</Card> : null}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Spend in period" value={money(spend)} sub={`${count(impressions, "impression")} · ${count(clicks, "click")} · CTR ${pct(clicks, impressions)}`} />
              <Stat label="Posted to ledger" value={money(r.ledger.charges_cents)} sub={`Refunds ${money(r.ledger.refunds_cents)} · adjustments ${money(r.ledger.adjustments_cents)}`} />
              <Stat label="Credits granted" value={money(r.ledger.credits_cents)} sub="Promotional / manual" />
              <Stat label="Outstanding balances" value={money(r.outstanding.balance_cents)} sub={`${nf(r.outstanding.accounts_with_balance)} accounts · ${money(r.outstanding.unbilled_cents)} delivery not posted yet`} />
            </div>
            <Card className="mt-3 p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Spend by day</h3>
              {spend > 0 ? <ColumnChart data={r.series.map((d) => ({ day: d.day, n: Math.round(Number(d.spend_cents)) / 100 }))} label="Ad spend by day in dollars" unit="USD" /> : <p className="py-6 text-center text-[14px] text-ab-muted">No ad spend in this period.</p>}
            </Card>
          </>
        )}
      </Section>
      {r ? (
        <>
          <Section title="Spend by advertiser" sub="Top 25 in the period.">
            {r.by_business.length === 0 ? <Empty title="No advertiser spent in this period" /> : (
              <div className="overflow-x-auto rounded-2xl border border-ab-line">
                <table className="w-full min-w-[520px] text-left text-[14px]">
                  <caption className="sr-only">Spend by advertiser</caption>
                  <thead className="bg-ab-surf text-[12px] font-semibold text-ab-muted"><tr><th scope="col" className="px-4 py-2.5">Business</th><th scope="col" className="px-2 py-2.5 text-right">Impressions</th><th scope="col" className="px-2 py-2.5 text-right">Clicks</th><th scope="col" className="px-4 py-2.5 text-right">Spend</th></tr></thead>
                  <tbody>{r.by_business.map((b) => (
                    <tr key={b.id} className="border-t border-ab-line"><td className="px-4 py-2.5"><span className="flex items-center gap-1.5"><span className="truncate font-bold text-ab-text">{b.name}</span>{b.is_test ? <TestBadge /> : null}{b.status !== "active" ? <Pill tone="danger">{b.status}</Pill> : null}</span></td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-ab-text">{nf(b.impressions)}</td><td className="px-2 py-2.5 text-right tabular-nums text-ab-text">{nf(b.clicks)}</td><td className="px-4 py-2.5 text-right font-bold tabular-nums text-ab-text">{money(b.spend_cents)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Section>
          <Section title="Refunds" sub={`Refund entries posted between ${fmtDate(r.from)} and ${fmtDate(r.to)}.`}>
            {r.refunds.length === 0 ? <Empty title="No refunds in this period" /> : (
              <ul className="overflow-hidden rounded-2xl border border-ab-line">{r.refunds.map((x, i) => (
                <li key={x.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 bg-ab-surf px-4 py-3 ${i ? "border-t border-ab-line" : ""}`}>
                  <span className="min-w-0 flex-1 basis-[200px]"><span className="block text-[14px] font-bold text-ab-text">{x.business.name}</span><span className="block break-words text-[13px] text-ab-muted">{x.description} · {fmtDateTime(x.created_at)}</span></span>
                  <span className="text-[15px] font-bold tabular-nums text-ab-text">{money(x.amount_cents)}</span>
                </li>))}</ul>
            )}
          </Section>
        </>
      ) : null}
    </>
  );
}
