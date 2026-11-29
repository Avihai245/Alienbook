"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Pause, Pencil, Play, Plus, Send, Trash2 } from "lucide-react";
import { ColumnChart, LineChart } from "@/features/admin/charts";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { archiveAd, deleteCampaign, getCampaign, insights, saveAd, setPaused, submitCampaign, type Ad, type AdDraft, type FeedAd } from "./api";
import { AdEditor, adProblem, EMPTY_AD } from "./AdEditor";
import { describeTargeting } from "./AudienceFields";
import { useBusiness } from "./BusinessShell";
import { objectiveLabel } from "./CampaignsView";
import { SponsoredCard } from "./SponsoredCard";
import { Banner, btnDanger, btnGhost, btnPrimary, Card, count, DELIVERY, DeliveryPill, downloadCsv, ErrorBlock, errText, fmtDateTime, fmtDay, Loading, money, nf, pct, Pill, REVIEW, Section, selectCls, Stat, useAsync } from "./ui";

const adToFeed = (a: Ad, advertiser: string): FeedAd => ({ ad_id: a.id, campaign_id: "", advertiser, headline: a.headline, body: a.body, media_url: a.media_url, cta_label: a.cta_label, destination_url: a.destination_url, in_app_target: a.in_app_target });

export function CampaignDetail() {
  const { ctx, id, base, reload } = useBusiness();
  const { cid } = useParams<{ cid: string }>();
  const router = useRouter();
  const [days, setDays] = useState(14);
  const q = useAsync(() => getCampaign(cid), [cid]);
  const series = useAsync(() => insights(id, cid, days), [id, cid, days]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<null | "delete" | { archive: Ad }>(null);
  const [editAd, setEditAd] = useState<null | { id: string | null; draft: AdDraft; status?: string }>(null);
  const [adErr, setAdErr] = useState<string | null>(null);
  if (q.error) return <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  if (!q.data) return <Loading />;
  const { campaign: c, targeting, ads } = q.data;
  const can = ctx.caps.manage_ads;
  const active = ctx.business.status === "active";
  const s = series.data?.series ?? [];
  const live = ads.filter((a) => a.status === "active");
  const drafts = live.filter((a) => a.review_status === "draft").length;
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast(ok); await Promise.all([q.reload(), reload()]); } catch (e) { toast("That didn't work", errText(e), "error"); } finally { setBusy(false); }
  };
  const saveAdNow = async () => {
    if (!editAd) return;
    const p = adProblem(editAd.draft); if (p) { setAdErr(p); return; }
    setBusy(true); setAdErr(null);
    try {
      const r = await saveAd(cid, editAd.id, editAd.draft);
      toast(r.review_status === "pending" ? "Saved — sent to review" : "Ad saved"); setEditAd(null); await Promise.all([q.reload(), reload()]);
    } catch (e) { setAdErr(errText(e)); } finally { setBusy(false); }
  };
  const exportCsv = () => downloadCsv(`${c.name.replace(/[^\w-]+/g, "_")}-daily.csv`, ["Day (UTC)", "Impressions", "Reach", "Clicks", "CTR %", "Spend (USD)", "CPM (USD)", "CPC (USD)"],
    s.map((d) => [d.day, d.impressions, d.reach, d.clicks, d.impressions ? ((d.clicks / d.impressions) * 100).toFixed(2) : "", (Number(d.spend_cents) / 100).toFixed(2),
      d.impressions ? ((Number(d.spend_cents) / d.impressions) * 10).toFixed(2) : "", d.clicks ? (Number(d.spend_cents) / d.clicks / 100).toFixed(2) : ""]));
  const spend = Number(c.spend_cents);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-[13px] text-ab-muted"><Link href={`${base}/campaigns`} className="font-bold text-ab-ink hover:underline">Campaigns</Link> / {c.name}</nav>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 basis-[240px]">
          <h2 className="break-words text-[23px] font-extrabold leading-7 text-ab-text">{c.name}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-ab-muted"><DeliveryPill d={c.delivery} /><span>{DELIVERY[c.delivery]?.why}</span></p>
        </div>
        {can ? (
          <div className="flex flex-wrap gap-2">
            {c.status === "draft" || drafts > 0 ? <button className={btnPrimary} disabled={busy || live.length === 0 || !active} onClick={() => act(() => submitCampaign(cid), "Submitted for review")}><Send className="h-4 w-4" />Submit for review</button> : null}
            {c.status === "active" ? <button className={btnGhost} disabled={busy} onClick={() => act(() => setPaused(cid, true), "Campaign paused")}><Pause className="h-4 w-4" />Pause</button> : null}
            {c.status === "paused" ? <button className={btnPrimary} disabled={busy || !active} onClick={() => act(() => setPaused(cid, false), "Campaign resumed")}><Play className="h-4 w-4" />Resume</button> : null}
            {c.status !== "ended" && active ? <Link href={`${base}/campaigns/${cid}/edit`} className={btnGhost}><Pencil className="h-4 w-4" />Edit</Link> : null}
            {c.status !== "ended" ? <button className={btnDanger} disabled={busy} onClick={() => setConfirm("delete")}><Trash2 className="h-4 w-4" />{c.impressions > 0 ? "End" : "Delete"}</button> : null}
          </div>
        ) : null}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Spend" value={money(spend)} sub={`${money(c.spend_today_cents)} today · ${money(c.daily_budget_cents)}/day${c.lifetime_budget_cents ? ` · ${money(c.lifetime_budget_cents)} total` : ""}`} />
        <Stat label="Impressions" value={nf(c.impressions)} sub={`Reach ${count(c.reach, "being")}`} />
        <Stat label="Clicks" value={nf(c.clicks)} sub={`CTR ${pct(c.clicks, c.impressions)}`} />
        <Stat label={c.billing_event === "click" ? "Cost per click" : "Cost per 1,000 impressions"} value={c.billing_event === "click" ? (c.clicks ? money(spend / c.clicks) : "—") : c.impressions ? money((spend / c.impressions) * 1000) : "—"} sub={`Bid ${money(c.bid_cents)}`} />
      </div>

      <Section title="Results by day" sub="UTC days, from the daily rollup that billing also uses."
        actions={<>
          <label className="sr-only" htmlFor="cd-days">Period</label>
          <select id="cd-days" className={selectCls} value={days} onChange={(e) => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select>
          <button className={btnGhost} onClick={exportCsv} disabled={!s.length}>Export CSV</button>
        </>}>
        {series.error ? <ErrorBlock error={series.error} onRetry={() => void series.reload()} /> : !series.data ? <Loading rows={2} /> : s.every((d) => d.impressions === 0) ? (
          <Card className="px-5 py-8 text-center text-[14px] text-ab-muted">No delivery in this period yet. {DELIVERY[c.delivery]?.why}</Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Impressions</h3><ColumnChart data={s.map((d) => ({ day: d.day, n: d.impressions }))} label="Impressions by day" unit="impressions" /></Card>
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Reach</h3><ColumnChart data={s.map((d) => ({ day: d.day, n: d.reach }))} label="Beings reached by day" unit="beings" /></Card>
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Clicks</h3><ColumnChart data={s.map((d) => ({ day: d.day, n: d.clicks }))} label="Clicks by day" unit="clicks" /></Card>
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">CTR</h3><LineChart data={s.map((d) => ({ day: d.day, n: d.impressions ? Math.round((d.clicks / d.impressions) * 10000) / 100 : null }))} label="Click-through rate by day" unit="%" missing="no impressions" /></Card>
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">Spend</h3><LineChart data={s.map((d) => ({ day: d.day, n: Math.round(Number(d.spend_cents)) / 100 }))} label="Spend by day" unit="USD" /></Card>
            <Card className="p-4"><h3 className="mb-2 text-[15px] font-bold text-ab-text">{c.billing_event === "click" ? "Cost per click" : "CPM"}</h3>
              <LineChart data={s.map((d) => ({ day: d.day, n: c.billing_event === "click" ? (d.clicks ? Math.round(Number(d.spend_cents) / d.clicks) / 100 : null) : d.impressions ? Math.round((Number(d.spend_cents) / d.impressions) * 1000) / 100 : null }))}
                label={c.billing_event === "click" ? "Cost per click by day" : "Cost per 1,000 impressions by day"} unit="USD" missing={c.billing_event === "click" ? "no clicks" : "no impressions"} /></Card>
          </div>
        )}
      </Section>

      <Section title="Ads" sub="Each ad is reviewed on its own. Editing what an approved ad says or links to sends it back to review."
        actions={can && c.status !== "ended" && active && live.length < 6 ? <button className={btnGhost} onClick={() => { setAdErr(null); setEditAd({ id: null, draft: EMPTY_AD }); }}><Plus className="h-4 w-4" />Add ad</button> : null}>
        {ads.length === 0 ? <Banner tone="warn" title="This campaign has no ad">Add an ad to submit the campaign for review.</Banner> : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {ads.map((a) => (
              <li key={a.id} className="overflow-hidden rounded-2xl border border-ab-line bg-ab-surf">
                <div className="flex flex-wrap items-center gap-2 border-b border-ab-line px-4 py-2.5">
                  {a.status === "archived" ? <Pill>Removed</Pill> : <Pill tone={REVIEW[a.review_status].tone}>{REVIEW[a.review_status].label}</Pill>}
                  <span className="text-[12px] text-ab-muted">{a.review_status === "pending" ? `Submitted ${fmtDateTime(a.submitted_at)}` : a.reviewed_at ? `Reviewed ${fmtDateTime(a.reviewed_at)}` : `Created ${fmtDay(a.created_at)}`}</span>
                  <span className="flex-1" />
                  {can && a.status === "active" && c.status !== "ended" && active ? (
                    <>
                      <button className="rounded-full px-2 py-1 text-[13px] font-bold text-ab-ink hover:underline" onClick={() => { setAdErr(null); setEditAd({ id: a.id, status: a.review_status, draft: { headline: a.headline, body: a.body ?? "", url: a.in_app_target ?? a.destination_url ?? "", cta_label: a.cta_label ?? "Learn more", media_url: a.media_url } }); }}>Edit</button>
                      <button className="rounded-full px-2 py-1 text-[13px] font-bold text-ab-danger hover:underline" onClick={() => setConfirm({ archive: a })}>Remove</button>
                    </>
                  ) : null}
                </div>
                {a.review_status === "rejected" && a.status === "active" ? <p role="status" className="border-b border-ab-line bg-ab-danger/[0.06] px-4 py-2.5 text-[13px] leading-[18px] text-ab-text"><span className="font-bold">Not approved:</span> {a.rejection_reason ?? "See the advertising rules."} Edit the ad to send it back to review.</p> : null}
                <div className="bg-ab-bg"><SponsoredCard ad={adToFeed(a, ctx.business.name)} preview /></div>
                <p className="border-t border-ab-line px-4 py-2.5 text-[13px] tabular-nums text-ab-muted">{count(a.impressions, "impression")} · {count(a.clicks, "click")} · CTR {pct(a.clicks, a.impressions)} · {money(a.spend_cents)}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Setup">
        <Card className="p-4">
          <dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
            {([["Objective", objectiveLabel(c.objective)], ["Audience", describeTargeting(targeting)], ["Daily budget", money(c.daily_budget_cents)], ["Total budget", c.lifetime_budget_cents ? money(c.lifetime_budget_cents) : "No limit"],
              ["Bid", `${money(c.bid_cents)} ${c.billing_event === "click" ? "per click" : "per 1,000 impressions"}`], ["Schedule", `${fmtDateTime(c.start_date)} → ${c.end_date ? fmtDateTime(c.end_date) : "no end date"}`]] as [string, string][]).map(([k, v]) => (
              <div key={k} className="min-w-0"><dt className="text-[13px] font-semibold text-ab-muted">{k}</dt><dd className="break-words text-ab-text">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-[13px] text-ab-muted">Problem with this campaign? <Link href={`/support?topic=ads&business=${id}&campaign=${cid}`} className="font-bold text-ab-ink hover:underline">Contact advertiser support</Link></p>
        </Card>
      </Section>

      <Modal open={!!editAd} onClose={() => setEditAd(null)} title={editAd?.id ? "Edit ad" : "Add ad"} width={920}
        footer={<div className="flex flex-wrap items-center justify-end gap-2">{adErr ? <p role="alert" className="mr-auto text-[13px] text-ab-danger">{adErr}</p> : editAd?.status === "approved" ? <p className="mr-auto text-[13px] text-ab-muted">Changing this approved ad pauses it until it is reviewed again.</p> : null}
          <button className={btnGhost} onClick={() => setEditAd(null)}>Cancel</button><button className={btnPrimary} disabled={busy} onClick={saveAdNow}>Save ad</button></div>}>
        {editAd ? <div className="px-4 pb-4"><AdEditor value={editAd.draft} onChange={(d) => setEditAd({ ...editAd, draft: d })} advertiser={ctx.business.name} /></div> : null}
      </Modal>
      <ConfirmDialog open={confirm === "delete"} onClose={() => setConfirm(null)} danger
        title={c.impressions > 0 ? "End this campaign?" : "Delete this campaign?"} confirmLabel={c.impressions > 0 ? "End campaign" : "Delete"}
        body={c.impressions > 0 ? "Delivery stops for good. Results and charges stay in your reports and invoices." : "This draft has no delivery and will be removed."}
        onConfirm={async () => { setConfirm(null); setBusy(true); try { const r = await deleteCampaign(cid); void reload(); if (r.deleted) { toast("Campaign deleted"); router.push(`${base}/campaigns`); } else { toast("Campaign ended"); await q.reload(); } } catch (e) { toast("That didn't work", errText(e), "error"); } finally { setBusy(false); } }} />
      <ConfirmDialog open={!!confirm && confirm !== "delete"} onClose={() => setConfirm(null)} danger title="Remove this ad?" confirmLabel="Remove" body="It stops being shown. Its results stay in the campaign totals."
        onConfirm={async () => { const a = confirm && confirm !== "delete" ? confirm.archive : null; setConfirm(null); if (a) await act(() => archiveAd(a.id), "Ad removed"); }} />
    </>
  );
}
