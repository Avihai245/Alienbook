"use client";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { ColumnChart, LineChart } from "@/features/admin/charts";
import { insights, listCampaigns } from "./api";
import { useBusiness } from "./BusinessShell";
import { btnGhost, btnPrimary, Card, count, DeliveryPill, Empty, ErrorBlock, Loading, money, nf, pct, Section, selectCls, Stat, useAsync } from "./ui";

export function OverviewView() {
  const { ctx, id, base } = useBusiness();
  const [days, setDays] = useState(14);
  const series = useAsync(() => insights(id, null, days), [id, days]);
  const camps = useAsync(() => listCampaigns(id), [id]);
  const s = series.data?.series ?? [];
  const tot = s.reduce((a, d) => ({ impressions: a.impressions + d.impressions, reach: a.reach + d.reach, clicks: a.clicks + d.clicks, spend: a.spend + Number(d.spend_cents) }), { impressions: 0, reach: 0, clicks: 0, spend: 0 });
  const list = camps.data ?? [];
  const attention = list.filter((c) => ["rejected", "no_funds", "spend_cap", "no_ads"].includes(c.delivery));
  const canManage = ctx.caps.manage_ads && ctx.business.status === "active";
  return (
    <>
      <Section title="Overview" sub={`Results for the last ${days} days (UTC). Updated as impressions and clicks are recorded.`}
        actions={<>
          <label className="sr-only" htmlFor="ov-days">Period</label>
          <select id="ov-days" className={selectCls} value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
          {canManage ? <Link href={`${base}/campaigns/new`} className={btnPrimary}><Plus className="h-4 w-4" strokeWidth={2.5} />New campaign</Link> : null}
        </>}>
        {series.error ? <ErrorBlock error={series.error} onRetry={() => void series.reload()} /> : series.loading && !series.data ? <Loading rows={2} /> : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Spend" value={money(tot.spend)} sub={ctx.account ? `Balance ${money(ctx.account.available_cents)}` : undefined} href={ctx.caps.billing_view ? `${base}/billing` : undefined} />
              <Stat label="Impressions" value={nf(tot.impressions)} sub={tot.impressions ? `CPM ${money((tot.spend / tot.impressions) * 1000)}` : "No delivery in this period"} />
              <Stat label="Clicks" value={nf(tot.clicks)} sub={`CTR ${pct(tot.clicks, tot.impressions)}`} />
              <Stat label="Campaigns on" value={nf(ctx.counts.on)} sub={`${nf(ctx.counts.campaigns)} total · ${count(ctx.ads.pending, "ad")} in review`} href={`${base}/campaigns`} />
            </div>
            {tot.impressions > 0 ? (
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Impressions by day</h3><ColumnChart data={s.map((d) => ({ day: d.day, n: d.impressions }))} label="Impressions by day" unit="impressions" /></Card>
                <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Spend by day</h3><LineChart data={s.map((d) => ({ day: d.day, n: Math.round(Number(d.spend_cents)) / 100 }))} label="Spend by day in dollars" unit="USD" /></Card>
              </div>
            ) : null}
          </>
        )}
      </Section>

      {attention.length > 0 ? (
        <Section title="Needs attention">
          <ul className="space-y-2">
            {attention.map((c) => (
              <li key={c.id}><Link href={`${base}/campaigns/${c.id}`} className="flex flex-wrap items-center gap-2 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 hover:bg-ab-text/[0.04]">
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold text-ab-text">{c.name}</span><DeliveryPill d={c.delivery} />
              </Link></li>
            ))}
          </ul>
        </Section>
      ) : null}

      <Section title="Recent campaigns" actions={list.length > 0 ? <Link href={`${base}/campaigns`} className={btnGhost}>All campaigns</Link> : null}>
        {camps.error ? <ErrorBlock error={camps.error} onRetry={() => void camps.reload()} /> : camps.loading && !camps.data ? <Loading /> : list.length === 0 ? (
          <Empty title="No campaigns yet" body="A campaign has one objective, an audience, a budget and one or more ads. Every ad is reviewed before it is shown."
            action={canManage ? <Link href={`${base}/campaigns/new`} className={btnPrimary}>Create your first campaign</Link> : undefined} />
        ) : (
          <ul className="space-y-2">
            {list.slice(0, 5).map((c) => (
              <li key={c.id}><Link href={`${base}/campaigns/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 hover:bg-ab-text/[0.04]">
                <span className="min-w-0 flex-1 basis-[180px] truncate text-[15px] font-bold text-ab-text">{c.name}</span>
                <DeliveryPill d={c.delivery} />
                <span className="text-[13px] tabular-nums text-ab-muted">{count(c.impressions, "impression")} · {count(c.clicks, "click")} · {money(c.spend_cents)}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
