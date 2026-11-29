"use client";
import Link from "next/link";
import { useState } from "react";
import { Pause, Play, Plus } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { listCampaigns, setPaused, type Campaign } from "./api";
import { useBusiness } from "./BusinessShell";
import { btnGhost, btnPrimary, DELIVERY, DeliveryPill, downloadCsv, Empty, ErrorBlock, errText, fmtDay, Loading, money, nf, pct, Section, selectCls, useAsync } from "./ui";

const FILTERS = [["all", "All"], ["on", "On"], ["paused", "Paused"], ["draft", "Drafts"], ["ended", "Ended"]] as const;
type Filter = (typeof FILTERS)[number][0];
export const objectiveLabel = (o: string) => (o === "traffic" ? "Traffic · CPC" : o === "awareness" ? "Awareness · CPM" : `${o[0]?.toUpperCase()}${o.slice(1)} · CPM`);

export function CampaignsView() {
  const { ctx, id, base, reload } = useBusiness();
  const q = useAsync(() => listCampaigns(id), [id]);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const canManage = ctx.caps.manage_ads;
  const all = q.data ?? [];
  const list = all.filter((c) => filter === "all" || (filter === "on" ? c.status === "active" : c.status === filter));
  const toggle = async (c: Campaign) => {
    setBusy(c.id);
    try { await setPaused(c.id, c.status === "active"); toast(c.status === "active" ? "Campaign paused" : "Campaign resumed"); await Promise.all([q.reload(), reload()]); }
    catch (e) { toast("That didn't work", errText(e), "error"); } finally { setBusy(null); }
  };
  const exportCsv = () => downloadCsv(`campaigns-${new Date().toISOString().slice(0, 10)}.csv`,
    ["Campaign", "Objective", "Status", "Daily budget (USD)", "Total budget (USD)", "Impressions", "Reach", "Clicks", "CTR %", "Spend (USD)", "Start", "End"],
    list.map((c) => [c.name, c.objective, DELIVERY[c.delivery]?.label ?? c.delivery, (c.daily_budget_cents / 100).toFixed(2), c.lifetime_budget_cents ? (c.lifetime_budget_cents / 100).toFixed(2) : "",
      c.impressions, c.reach, c.clicks, c.impressions ? ((c.clicks / c.impressions) * 100).toFixed(2) : "", (Number(c.spend_cents) / 100).toFixed(2), c.start_date?.slice(0, 10) ?? "", c.end_date?.slice(0, 10) ?? ""]));
  return (
    <Section title="Campaigns" sub="Lifetime results. Open a campaign for daily charts and its ads."
      actions={<>
        <label className="sr-only" htmlFor="c-filter">Show</label>
        <select id="c-filter" className={selectCls} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>{FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        {list.length > 0 ? <button className={btnGhost} onClick={exportCsv}>Export CSV</button> : null}
        {canManage && ctx.business.status === "active" ? <Link href={`${base}/campaigns/new`} className={btnPrimary}><Plus className="h-4 w-4" strokeWidth={2.5} />New campaign</Link> : null}
      </>}>
      {q.error ? <ErrorBlock error={q.error} onRetry={() => void q.reload()} /> : q.loading && !q.data ? <Loading /> : list.length === 0 ? (
        <Empty title={all.length === 0 ? "No campaigns yet" : "Nothing matches this filter"} body={all.length === 0 ? "Create a campaign to reach beings in the feed. Every ad is reviewed before it is shown." : undefined}
          action={all.length === 0 && canManage ? <Link href={`${base}/campaigns/new`} className={btnPrimary}>Create campaign</Link> : undefined} />
      ) : (
        <>
          {/* Table from md up; stacked cards on phones (no horizontal scroll at 390px). */}
          <div className="hidden overflow-hidden rounded-2xl border border-ab-line md:block">
            <table className="w-full text-left text-[14px]">
              <caption className="sr-only">Campaigns</caption>
              <thead className="bg-ab-surf text-[12px] font-semibold text-ab-muted"><tr>
                <th scope="col" className="px-4 py-2.5">Campaign</th><th scope="col" className="px-2 py-2.5">Delivery</th><th scope="col" className="px-2 py-2.5 text-right">Budget</th>
                <th scope="col" className="px-2 py-2.5 text-right">Spend</th><th scope="col" className="px-2 py-2.5 text-right">Impressions</th><th scope="col" className="px-2 py-2.5 text-right">Clicks</th>
                <th scope="col" className="px-2 py-2.5 text-right">CTR</th><th scope="col" className="px-4 py-2.5"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id} className="border-t border-ab-line">
                    <td className="max-w-[260px] px-4 py-3"><Link href={`${base}/campaigns/${c.id}`} className="block truncate font-bold text-ab-text hover:underline">{c.name}</Link>
                      <span className="block truncate text-[12px] text-ab-muted">{objectiveLabel(c.objective)} · {fmtDay(c.start_date, false)}{c.end_date ? ` – ${fmtDay(c.end_date, false)}` : " – no end"}</span></td>
                    <td className="px-2 py-3"><DeliveryPill d={c.delivery} /></td>
                    <td className="px-2 py-3 text-right tabular-nums text-ab-text">{money(c.daily_budget_cents)}<span className="text-ab-muted">/day</span>{c.lifetime_budget_cents ? <span className="block text-[12px] text-ab-muted">{money(c.lifetime_budget_cents)} total</span> : null}</td>
                    <td className="px-2 py-3 text-right tabular-nums text-ab-text">{money(c.spend_cents)}</td>
                    <td className="px-2 py-3 text-right tabular-nums text-ab-text">{nf(c.impressions)}</td>
                    <td className="px-2 py-3 text-right tabular-nums text-ab-text">{nf(c.clicks)}</td>
                    <td className="px-2 py-3 text-right tabular-nums text-ab-text">{pct(c.clicks, c.impressions)}</td>
                    <td className="px-4 py-3 text-right">{canManage && (c.status === "active" || c.status === "paused") ? <PauseBtn c={c} busy={busy === c.id} onClick={() => toggle(c)} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-2 md:hidden">
            {list.map((c) => (
              <li key={c.id} className="rounded-2xl border border-ab-line bg-ab-surf p-4">
                <div className="flex items-start gap-2">
                  <Link href={`${base}/campaigns/${c.id}`} className="min-w-0 flex-1"><span className="block break-words text-[15px] font-bold text-ab-text">{c.name}</span><span className="block text-[12px] text-ab-muted">{objectiveLabel(c.objective)}</span></Link>
                  <DeliveryPill d={c.delivery} />
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[13px]">
                  {[["Budget", `${money(c.daily_budget_cents)}/day`], ["Spend", money(c.spend_cents)], ["Impressions", nf(c.impressions)], ["Clicks", nf(c.clicks)], ["CTR", pct(c.clicks, c.impressions)]].map(([k, v]) => (
                    <div key={k}><dt className="text-ab-muted">{k}</dt><dd className="font-bold tabular-nums text-ab-text">{v}</dd></div>
                  ))}
                </dl>
                {canManage && (c.status === "active" || c.status === "paused") ? <div className="mt-3"><PauseBtn c={c} busy={busy === c.id} onClick={() => toggle(c)} /></div> : null}
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}

function PauseBtn({ c, busy, onClick }: { c: Campaign; busy: boolean; onClick: () => void }) {
  const on = c.status === "active";
  return (
    <button onClick={onClick} disabled={busy} aria-label={`${on ? "Pause" : "Resume"} ${c.name}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-50">
      {on ? <><Pause className="h-3.5 w-3.5" />Pause</> : <><Play className="h-3.5 w-3.5" />Resume</>}
    </button>
  );
}
