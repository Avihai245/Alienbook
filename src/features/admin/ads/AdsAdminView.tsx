"use client";
import { useState } from "react";
import { describeTargeting } from "@/features/business/AudienceFields";
import { SponsoredCard } from "@/features/business/SponsoredCard";
import { count, DeliveryPill, money } from "@/features/business/ui";
import type { FeedAd } from "@/features/business/api";
import { toast } from "@/components/ui/toast";
import {
  adjustBalance, getBusiness, listBusinesses, listCampaigns, listReports, resolveReport, reviewDecide, reviewQueue, setBusinessStatus,
  type AdminBusiness, type AdsAdminError, type ReviewAd, type ReviewStatus,
} from "./api";
import { ago, btnDanger, btnGhost, btnPrimary, Card, Chips, Drawer, Empty, ErrorBlock, Field, fmtDate, fmtDateTime, inputCls, KV, Loading, nf, NoAccess, Pill, ReasonDialog, Section, selectCls, TestBadge, useAsync, Who } from "../ui";

type Tab = "review" | "reports" | "advertisers" | "campaigns";
const denied = (e: unknown) => !!(e as AdsAdminError)?.denied;
const feedAd = (a: { id: string; headline: string; body: string | null; media_url: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null }, advertiser: string): FeedAd =>
  ({ ad_id: a.id, campaign_id: "", advertiser, headline: a.headline, body: a.body, media_url: a.media_url, cta_label: a.cta_label, destination_url: a.destination_url, in_app_target: a.in_app_target });

export function AdsAdminView() {
  const [tab, setTab] = useState<Tab>("review");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <Chips<Tab> label="Advertising sections" value={tab} onChange={setTab}
        options={[{ key: "review", label: "Review queue" }, { key: "reports", label: "Reported ads" }, { key: "advertisers", label: "Advertisers" }, { key: "campaigns", label: "Campaigns" }]} />
      <div className="mt-5">
        {tab === "review" ? <ReviewQueue onBusiness={setOpen} /> : tab === "reports" ? <Reports onBusiness={setOpen} /> : tab === "advertisers" ? <Advertisers onOpen={setOpen} /> : <Campaigns onBusiness={setOpen} />}
      </div>
      <BusinessDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}

function Destination({ a }: { a: { destination_url: string | null; in_app_target: string | null } }) {
  const u = a.in_app_target ?? a.destination_url ?? "";
  return <span className="break-all font-mono text-[12px] text-ab-text">{u}</span>;   // shown as text: reviewers check the address before opening anything
}

function ReviewQueue({ onBusiness }: { onBusiness: (id: string) => void }) {
  const [status, setStatus] = useState<ReviewStatus>("pending");
  const q = useAsync(() => reviewQueue(status), [status]);
  const [act, setAct] = useState<{ ad: ReviewAd; decision: "approved" | "rejected" } | null>(null);
  if (q.error) return denied(q.error) ? <NoAccess what="ad review" /> : <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  return (
    <Section title="Ad review" sub="Every ad is checked before delivery. Approving or rejecting is audited and the advertiser's team is notified. Rejecting an approved ad takes it down."
      actions={<Chips<ReviewStatus> label="Review status" value={status} onChange={setStatus} counts={q.data?.counts}
        options={[{ key: "pending", label: "Waiting" }, { key: "approved", label: "Approved" }, { key: "rejected", label: "Rejected" }]} />}>
      {!q.data ? <Loading /> : q.data.items.length === 0 ? <Empty title={status === "pending" ? "Nothing is waiting for review" : `No ${status} ads`} /> : (
        <ul className="space-y-3">
          {q.data.items.map((a) => (
            <Card as="li" key={a.id} className="overflow-hidden">
              <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <div className="border-b border-ab-line bg-ab-bg lg:border-b-0 lg:border-r"><SponsoredCard ad={feedAd(a, a.business.name)} preview /></div>
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button className="text-[15px] font-bold text-ab-ink hover:underline" onClick={() => onBusiness(a.business.id)}>{a.business.name}</button>
                    {a.business.is_test ? <TestBadge /> : null}{a.business.status !== "active" ? <Pill tone="danger">{a.business.status}</Pill> : null}
                    {a.open_reports > 0 ? <Pill tone="warn">{a.open_reports} open {a.open_reports === 1 ? "report" : "reports"}</Pill> : null}
                  </div>
                  <KV rows={[
                    ["Campaign", `${a.campaign.name} · ${a.campaign.objective} · ${money(a.campaign.daily_budget_cents)}/day`],
                    ["Audience", describeTargeting(a.targeting)],
                    ["Destination", <Destination key="d" a={a} />],
                    ["Submitted", a.submitted_at ? `${fmtDateTime(a.submitted_at)} (${ago(a.submitted_at)})` : "—"],
                    ...(a.review_status !== "pending" ? [["Reviewed", `${fmtDateTime(a.reviewed_at)}${a.reviewer ? ` by @${a.reviewer.handle}` : ""}`] as [string, string]] : []),
                    ...(a.rejection_reason ? [["Reason", a.rejection_reason] as [string, string]] : []),
                  ]} />
                  <div><p className="mb-1 text-[12px] font-semibold text-ab-muted">Submitted by</p><Who p={a.submitter} /></div>
                  <div className="flex flex-wrap gap-2">
                    {a.review_status === "pending" ? <button className={btnPrimary} onClick={() => setAct({ ad: a, decision: "approved" })}>Approve</button> : null}
                    {a.review_status !== "rejected" ? <button className={btnDanger} onClick={() => setAct({ ad: a, decision: "rejected" })}>{a.review_status === "approved" ? "Take down" : "Reject"}</button> : null}
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </ul>
      )}
      <ReasonDialog open={!!act} onClose={() => setAct(null)} danger={act?.decision === "rejected"} reasonRequired={act?.decision === "rejected"}
        title={act?.decision === "approved" ? "Approve this ad?" : "Reject this ad?"} confirmLabel={act?.decision === "approved" ? "Approve" : "Reject"}
        reasonLabel="Reason (shown to the advertiser and kept in the audit log)"
        body={act ? <>“{act.ad.headline}” by {act.ad.business.name}. {act.decision === "approved" ? "It can be delivered as soon as the campaign is funded and scheduled." : "The advertiser can edit the ad to send it back to review."}</> : null}
        onConfirm={async (reason) => { if (!act) return; await reviewDecide(act.ad.id, act.decision, reason || null); toast(act.decision === "approved" ? "Ad approved" : "Ad rejected"); await q.reload(); }} />
    </Section>
  );
}

function Reports({ onBusiness }: { onBusiness: (id: string) => void }) {
  const [status, setStatus] = useState("open");
  const q = useAsync(() => listReports(status), [status]);
  const [act, setAct] = useState<{ id: string; action: "dismiss" | "reject_ad"; headline: string } | null>(null);
  if (q.error) return denied(q.error) ? <NoAccess what="ad reports" /> : <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  return (
    <Section title="Reported ads" sub="Reports beings sent from the “Report ad” menu on a sponsored card."
      actions={<Chips label="Report status" value={status} onChange={setStatus} options={[{ key: "open", label: "Open" }, { key: "actioned", label: "Ad taken down" }, { key: "dismissed", label: "Dismissed" }]} />}>
      {!q.data ? <Loading /> : q.data.length === 0 ? <Empty title="No reports here" /> : (
        <ul className="space-y-3">
          {q.data.map((r) => (
            <Card as="li" key={r.id} className="overflow-hidden">
              <div className="grid lg:grid-cols-2">
                <div className="border-b border-ab-line bg-ab-bg lg:border-b-0 lg:border-r"><SponsoredCard ad={feedAd(r.ad, r.business.name)} preview /></div>
                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2"><Pill tone="warn">{r.reason}</Pill><button className="text-[14px] font-bold text-ab-ink hover:underline" onClick={() => onBusiness(r.business.id)}>{r.business.name}</button><span className="text-[12px] text-ab-muted">{ago(r.created_at)}</span></div>
                  {r.details ? <p className="break-words text-[14px] leading-5 text-ab-text">{r.details}</p> : null}
                  <KV rows={[["Ad status", r.ad.review_status], ["Destination", <Destination key="d" a={r.ad} />], ...(r.resolution_note ? [["Resolution", r.resolution_note] as [string, string]] : [])]} />
                  <div><p className="mb-1 text-[12px] font-semibold text-ab-muted">Reported by</p><Who p={r.reporter} /></div>
                  {r.status === "open" ? <div className="flex flex-wrap gap-2"><button className={btnDanger} onClick={() => setAct({ id: r.id, action: "reject_ad", headline: r.ad.headline })}>Take the ad down</button>
                    <button className={btnGhost} onClick={() => setAct({ id: r.id, action: "dismiss", headline: r.ad.headline })}>Dismiss</button></div> : null}
                </div>
              </div>
            </Card>
          ))}
        </ul>
      )}
      <ReasonDialog open={!!act} onClose={() => setAct(null)} danger={act?.action === "reject_ad"} reasonRequired={act?.action === "reject_ad"}
        title={act?.action === "reject_ad" ? "Take this ad down?" : "Dismiss this report?"} confirmLabel={act?.action === "reject_ad" ? "Take down" : "Dismiss"}
        reasonLabel={act?.action === "reject_ad" ? "Reason (shown to the advertiser and kept in the audit log)" : "Note (kept in the audit log)"}
        body={act ? <>“{act.headline}”. {act.action === "reject_ad" ? "The ad is rejected, delivery stops and all open reports on it are closed." : "The ad keeps running."}</> : null}
        onConfirm={async (note) => { if (!act) return; await resolveReport(act.id, act.action, note || null); toast("Report resolved"); await q.reload(); }} />
    </Section>
  );
}

function Advertisers({ onOpen }: { onOpen: (id: string) => void }) {
  const [text, setText] = useState(""), [qs, setQs] = useState(""), [status, setStatus] = useState("");
  const q = useAsync(() => listBusinesses(qs, status || null), [qs, status]);
  if (q.error) return denied(q.error) ? <NoAccess what="the advertisers list" /> : <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  return (
    <Section title="Advertisers" sub="Business accounts with an ad account. Open one for its team, campaigns and balance."
      actions={<form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setQs(text.trim()); }}>
        <label className="sr-only" htmlFor="adv-q">Search businesses</label><input id="adv-q" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by name" className={`${inputCls} w-[200px]`} />
        <label className="sr-only" htmlFor="adv-s">Status</label><select id="adv-s" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}><option value="">Any status</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option></select>
        <button className={btnGhost}>Search</button></form>}>
      {!q.data ? <Loading /> : q.data.items.length === 0 ? <Empty title="No businesses match" /> : (
        <>
          <ul className="space-y-2">{q.data.items.map((b) => <BusinessRow key={b.id} b={b} onOpen={() => onOpen(b.id)} />)}</ul>
          <p className="mt-3 text-[12px] text-ab-muted">{nf(q.data.items.length)} of {nf(q.data.total)} businesses</p>
        </>
      )}
    </Section>
  );
}
function BusinessRow({ b, onOpen }: { b: AdminBusiness; onOpen: () => void }) {
  return (
    <li><button onClick={onOpen} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3 text-left transition-colors hover:bg-ab-text/[0.04]">
      <span className="min-w-0 flex-1 basis-[200px]"><span className="flex items-center gap-1.5"><span className="truncate text-[15px] font-bold text-ab-text">{b.name}</span>{b.is_test ? <TestBadge /> : null}{b.status !== "active" ? <Pill tone="danger">{b.status}</Pill> : null}</span>
        <span className="block truncate text-[13px] text-ab-muted">{b.owners.length ? b.owners.map((o) => "@" + o.handle).join(", ") : "no owner"} · created {fmtDate(b.created_at)}</span></span>
      <span className="text-[13px] tabular-nums text-ab-muted">{nf(b.campaigns_on)}/{nf(b.campaigns)} campaigns on{b.ads_pending ? ` · ${nf(b.ads_pending)} in review` : ""}</span>
      <span className="text-right"><span className="block text-[15px] font-bold tabular-nums text-ab-text">{money(b.available_cents)}</span><span className="block text-[12px] tabular-nums text-ab-muted">spent {money(b.spent_cents)}</span></span>
    </button></li>
  );
}

function Campaigns({ onBusiness }: { onBusiness: (id: string) => void }) {
  const [filter, setFilter] = useState("all");
  const q = useAsync(() => listCampaigns(filter), [filter]);
  if (q.error) return denied(q.error) ? <NoAccess what="the campaigns overview" /> : <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  return (
    <Section title="Campaigns" sub="All campaigns across advertisers with their current delivery state."
      actions={<Chips label="Campaign status" value={filter} onChange={setFilter} options={[{ key: "all", label: "All" }, { key: "active", label: "On" }, { key: "paused", label: "Paused" }, { key: "draft", label: "Drafts" }, { key: "ended", label: "Ended" }]} />}>
      {!q.data ? <Loading /> : q.data.items.length === 0 ? <Empty title="No campaigns" /> : (
        <>
          <ul className="space-y-2">
            {q.data.items.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-ab-line bg-ab-surf px-4 py-3">
                <span className="min-w-0 flex-1 basis-[200px]"><span className="block truncate text-[15px] font-bold text-ab-text">{c.name}</span>
                  <button className="text-[13px] font-semibold text-ab-ink hover:underline" onClick={() => onBusiness(c.business.id)}>{c.business.name}</button>{c.business.is_test ? <span className="ml-1.5 align-middle"><TestBadge /></span> : null}</span>
                <DeliveryPill d={c.delivery} />
                <span className="text-[13px] tabular-nums text-ab-muted">{c.objective} · {money(c.daily_budget_cents)}/day · {nf(c.impressions)} impr. · {count(c.clicks, "click")}</span>
                <span className="text-[15px] font-bold tabular-nums text-ab-text">{money(c.spend_cents)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] text-ab-muted">{nf(q.data.items.length)} of {count(q.data.total, "campaign")}</p>
        </>
      )}
    </Section>
  );
}

function BusinessDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useAsync(() => (id ? getBusiness(id) : Promise.resolve(null)), [id]);
  const [money_, setMoney] = useState<null | "credit" | "refund" | "adjustment">(null);
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState<null | "suspended" | "active" | "closed">(null);
  const d = id ? q.data : null;
  const cents = Math.round(Number(amount) * 100);
  return (
    <Drawer open={!!id} onClose={onClose} title={d?.business.name ?? "Advertiser"}>
      {q.error ? <ErrorBlock error={q.error} onRetry={() => void q.reload()} /> : !d ? <Loading /> : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={d.business.status === "active" ? "accent" : "danger"}>{d.business.status}</Pill>{d.business.is_test ? <TestBadge /> : null}
            {d.business.status_reason ? <span className="text-[13px] text-ab-muted">{d.business.status_reason}</span> : null}
          </div>
          <KV rows={[
            ["Balance", `${money(d.business.available_cents)} available · ${money(d.business.spent_cents)} spent${d.business.spend_cap_cents != null ? ` · cap ${money(d.business.spend_cap_cents)}` : ""}`],
            ["Legal name", d.business.legal_name ?? "—"], ["Country", d.business.country ?? "—"],
            ...(d.business.billing_email !== undefined ? [["Billing email", d.business.billing_email ?? "—"], ["Tax ID", d.business.tax_id ?? "—"]] as [string, string][] : []),
            ["Created", fmtDateTime(d.business.created_at)],
          ]} />
          {d.can.credit || d.can.suspend ? (
            <div className="flex flex-wrap gap-2">
              {d.can.credit ? <><button className={btnPrimary} onClick={() => { setAmount(""); setMoney("credit"); }}>Grant credit</button>
                <button className={btnGhost} onClick={() => { setAmount(""); setMoney("refund"); }}>Refund</button><button className={btnGhost} onClick={() => { setAmount(""); setMoney("adjustment"); }}>Adjust</button></> : null}
              {d.can.suspend ? (d.business.status === "active" ? <button className={btnDanger} onClick={() => setStatus("suspended")}>Suspend</button> : <button className={btnGhost} onClick={() => setStatus("active")}>Restore</button>) : null}
            </div>
          ) : null}
          <div><h3 className="mb-2 text-[15px] font-bold text-ab-text">Team</h3>
            <ul className="space-y-2">{d.team.map((m, i) => <li key={i} className="flex items-center justify-between gap-3"><Who p={m.user} /><Pill>{m.role}</Pill></li>)}</ul></div>
          <div><h3 className="mb-2 text-[15px] font-bold text-ab-text">Campaigns</h3>
            {d.campaigns.length === 0 ? <p className="text-[13px] text-ab-muted">None yet.</p> : (
              <ul className="space-y-2">{d.campaigns.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-ab-line px-3 py-2"><span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ab-text">{c.name}</span><DeliveryPill d={c.delivery} />
                <span className="text-[12px] tabular-nums text-ab-muted">{nf(c.impressions)} impr. · {money(c.spend_cents)}</span></li>)}</ul>
            )}</div>
          {d.ledger ? (
            <div><h3 className="mb-2 text-[15px] font-bold text-ab-text">Ledger (latest 50)</h3>
              {d.ledger.length === 0 ? <p className="text-[13px] text-ab-muted">No entries.</p> : (
                <ul className="overflow-hidden rounded-xl border border-ab-line">{d.ledger.map((l, i) => (
                  <li key={l.id} className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 ${i ? "border-t border-ab-line" : ""}`}>
                    <Pill>{l.kind}</Pill><span className="min-w-0 flex-1 basis-[160px] break-words text-[13px] text-ab-text">{l.description}<span className="block text-[12px] text-ab-muted">{fmtDateTime(l.created_at)}{l.by ? ` · @${l.by.handle}` : ""}</span></span>
                    <span className="text-right text-[13px] font-bold tabular-nums text-ab-text">{l.amount_cents > 0 ? "+" : "−"}{money(Math.abs(l.amount_cents))}<span className="block text-[12px] font-normal text-ab-muted">{money(l.balance_after_cents)}</span></span>
                  </li>))}</ul>
              )}</div>
          ) : null}
        </div>
      )}
      <ReasonDialog open={!!money_} onClose={() => setMoney(null)} reasonRequired disabled={!Number.isFinite(cents) || cents === 0 || (money_ !== "adjustment" && cents < 0)}
        title={money_ === "credit" ? "Grant promotional credit" : money_ === "refund" ? "Refund to the ad balance" : "Adjust the balance"} confirmLabel={money_ === "credit" ? "Grant credit" : money_ === "refund" ? "Refund" : "Post adjustment"}
        reasonLabel="Reason (shown in the advertiser's ledger and kept in the audit log)"
        body="This posts an entry to the append-only ledger. It cannot be edited or removed afterwards — only corrected by another entry. No real payment is taken or returned: there is no payment provider connected."
        onConfirm={async (reason) => { if (!id || !money_) return; await adjustBalance(id, money_, cents, reason); toast("Ledger entry posted"); await q.reload(); }}>
        <Field label={money_ === "adjustment" ? "Amount in USD (negative to take back)" : "Amount in USD"}><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} placeholder="50.00" /></Field>
      </ReasonDialog>
      <ReasonDialog open={!!status} onClose={() => setStatus(null)} danger={status !== "active"} reasonRequired={status !== "active"}
        title={status === "active" ? "Restore this business?" : "Suspend this business?"} confirmLabel={status === "active" ? "Restore" : "Suspend"} reasonLabel="Reason (shown to the owners and kept in the audit log)"
        body={status === "active" ? "Its campaigns can deliver again." : "Delivery of all its campaigns stops immediately and the team cannot make changes. Results, billing and invoices stay available to them."}
        onConfirm={async (reason) => { if (!id || !status) return; await setBusinessStatus(id, status, reason || null); toast("Status updated"); await q.reload(); }} />
    </Drawer>
  );
}
