"use client";
import Link from "next/link";
import { useState } from "react";
import { CreditCard } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { toast } from "@/components/ui/toast";
import { getBilling, listLedger, setSpendCap, updateBusiness, type LedgerRow } from "./api";
import { useBusiness } from "./BusinessShell";
import { Banner, btnGhost, btnPrimary, Card, downloadCsv, Empty, ErrorBlock, errText, Field, fmtDateTime, fmtDay, inputCls, Loading, money, monthLabel, Pill, Section, Stat, useAsync } from "./ui";

const KIND: Record<LedgerRow["kind"], { label: string; tone: "accent" | "muted" | "info" | "warn" }> = {
  credit: { label: "Credit", tone: "accent" }, charge: { label: "Charge", tone: "muted" }, refund: { label: "Refund", tone: "info" }, adjustment: { label: "Adjustment", tone: "warn" },
};

export function BillingView() {
  const { ctx, id, base, reload } = useBusiness();
  const q = useAsync(() => getBilling(id), [id]);
  const [rows, setRows] = useState<LedgerRow[] | null>(null);
  const [more, setMore] = useState(true), [loadingMore, setLoadingMore] = useState(false);
  const ledger = useAsync(async () => { const r = await listLedger(id, null); setRows(r); setMore(r.length === 30); return r; }, [id, q.data?.balance_cents]);
  const [fund, setFund] = useState(false), [cap, setCap] = useState<string | null>(null), [details, setDetails] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  if (!ctx.caps.billing_view) return <Banner tone="warn" title="Billing is limited to owners, admins and finance">Your role can see campaign spend in Campaigns, but not the balance, ledger or invoices.</Banner>;
  if (q.error) return <ErrorBlock error={q.error} onRetry={() => void q.reload()} />;
  if (!q.data) return <Loading />;
  const b = q.data; const biz = ctx.business; const canManage = b.can_manage && biz.status === "active";
  const loadMore = async () => {
    if (!rows?.length) return;
    setLoadingMore(true);
    try { const r = await listLedger(id, rows[rows.length - 1].id); setRows([...rows, ...r]); setMore(r.length === 30); } catch (e) { toast("Couldn't load more", errText(e), "error"); } finally { setLoadingMore(false); }
  };
  const saveCap = async () => {
    const v = cap?.trim() ? Math.round(Number(cap) * 100) : null;
    if (v != null && !(v >= 100)) { setErr("Enter at least $1.00, or leave it empty for no cap."); return; }
    setBusy(true); setErr(null);
    try { await setSpendCap(id, v); toast(v == null ? "Spend cap removed" : "Spend cap saved"); setCap(null); await Promise.all([q.reload(), reload()]); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const saveDetails = async () => {
    if (!details) return;
    setBusy(true); setErr(null);
    try { await updateBusiness(id, details); toast("Billing details saved"); setDetails(null); await reload(); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const openMonth = b.open_period;
  return (
    <>
      <Section title="Billing" sub="Prepaid: delivery is charged against the balance of this business. Campaigns stop when it reaches zero — the balance never goes negative."
        actions={<button className={btnPrimary} onClick={() => setFund(true)}><CreditCard className="h-4 w-4" />Add funds</button>}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Available balance" value={<span data-testid="balance">{money(b.available_cents)}</span>} sub={Number(b.pending_cents) > 0 ? `${money(b.balance_cents)} posted · ${money(b.pending_cents)} delivery not posted yet` : "Posted balance"} />
          <Stat label="Spent this month" value={money(b.month_spend_cents)} sub={monthLabel(openMonth)} href={`${base}/billing/invoices/${openMonth}`} />
          <Stat label="Spent in total" value={money(b.spent_cents)} />
          <Card className="p-4">
            <p className="text-[13px] font-semibold leading-4 text-ab-muted">Account spend cap</p>
            <p className="mt-1.5 text-[24px] font-extrabold leading-8 text-ab-text">{b.spend_cap_cents == null ? "None" : money(b.spend_cap_cents)}</p>
            {canManage ? <button className="mt-1 text-[13px] font-bold text-ab-ink hover:underline" onClick={() => { setErr(null); setCap(b.spend_cap_cents == null ? "" : (b.spend_cap_cents / 100).toFixed(2)); }}>{b.spend_cap_cents == null ? "Set a cap" : "Change"}</button> : null}
          </Card>
        </div>
      </Section>

      <Section title="Statements and invoices" sub="A numbered invoice is issued for every month with activity once the month has closed (UTC).">
        <ul className="overflow-hidden rounded-2xl border border-ab-line">
          <li className="flex flex-wrap items-center gap-3 bg-ab-surf px-4 py-3">
            <span className="min-w-0 flex-1 basis-[180px]"><span className="block text-[15px] font-bold text-ab-text">{monthLabel(openMonth)}</span><span className="block text-[13px] text-ab-muted">Current month · statement in progress</span></span>
            <Pill tone="info">Open</Pill>
            <Link href={`${base}/billing/invoices/${openMonth}`} className={btnGhost}>View statement</Link>
          </li>
          {b.invoices.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 border-t border-ab-line bg-ab-surf px-4 py-3">
              <span className="min-w-0 flex-1 basis-[180px]"><span className="block text-[15px] font-bold text-ab-text">{monthLabel(i.period_start)}</span><span className="block text-[13px] text-ab-muted">{i.number} · issued {fmtDay(i.issued_at)}</span></span>
              <span className="text-[15px] font-bold tabular-nums text-ab-text">{money(i.charges_cents - i.refunds_cents)}</span>
              <Link href={`${base}/billing/invoices/${i.period_start}`} className={btnGhost}>View invoice</Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Ledger" sub="Every movement of money on this account. Entries are never edited or removed; corrections are new entries."
        actions={rows?.length ? <button className={btnGhost} onClick={() => downloadCsv(`ledger-${new Date().toISOString().slice(0, 10)}.csv`, ["Entry", "Date (UTC)", "Type", "Description", "Amount (USD)", "Balance after (USD)"],
          rows.map((r) => [r.id, r.created_at, r.kind, r.description, (r.amount_cents / 100).toFixed(2), (r.balance_after_cents / 100).toFixed(2)]))}>Export CSV</button> : null}>
        {ledger.error ? <ErrorBlock error={ledger.error} onRetry={() => void ledger.reload()} /> : !rows ? <Loading /> : rows.length === 0 ? (
          <Empty title="No entries yet" body="Credits appear here when funds are added; charges appear as campaigns deliver." />
        ) : (
          <>
            <ul className="overflow-hidden rounded-2xl border border-ab-line" data-testid="ledger">
              {rows.map((r, i) => (
                <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 bg-ab-surf px-4 py-3 ${i ? "border-t border-ab-line" : ""}`}>
                  <Pill tone={KIND[r.kind].tone}>{KIND[r.kind].label}</Pill>
                  <span className="min-w-0 flex-1 basis-[200px]"><span className="block break-words text-[14px] text-ab-text">{r.description}</span><span className="block text-[12px] text-ab-muted">{fmtDateTime(r.created_at)} · entry #{r.id}</span></span>
                  <span className="text-right"><span className={`block text-[15px] font-bold tabular-nums ${r.amount_cents > 0 ? "text-ab-ink" : "text-ab-text"}`}>{r.amount_cents > 0 ? "+" : "−"}{money(Math.abs(r.amount_cents))}</span>
                    <span className="block text-[12px] tabular-nums text-ab-muted">Balance {money(r.balance_after_cents)}</span></span>
                </li>
              ))}
            </ul>
            {more ? <div className="mt-3 flex justify-center"><button className={btnGhost} disabled={loadingMore} onClick={loadMore}>Load older entries</button></div> : null}
          </>
        )}
      </Section>

      <Section title="Billing details" sub="Printed on invoices." actions={canManage ? <button className={btnGhost} onClick={() => { setErr(null); setDetails({ ...(ctx.caps.business ? { name: biz.name } : {}), legal_name: biz.legal_name ?? "", billing_email: biz.billing_email ?? "", country: biz.country ?? "", billing_address: biz.billing_address ?? "", tax_id: biz.tax_id ?? "" }); }}>Edit</button> : null}>
        <Card className="p-4"><dl className="grid gap-x-6 gap-y-3 text-[14px] sm:grid-cols-2">
          {([["Business name", biz.name], ["Legal name", biz.legal_name], ["Billing email", biz.billing_email], ["Country", biz.country], ["Billing address", biz.billing_address], ["Tax ID", biz.tax_id]] as [string, string | null | undefined][]).map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-[13px] font-semibold text-ab-muted">{k}</dt><dd className="whitespace-pre-wrap break-words text-ab-text">{v || "—"}</dd></div>
          ))}
        </dl></Card>
      </Section>

      <Modal open={fund} onClose={() => setFund(false)} title="Add funds" width={520} footer={<div className="flex justify-end gap-2"><Link href={`/support?topic=billing&business=${id}`} className={btnGhost}>Contact support</Link><button className={btnPrimary} onClick={() => setFund(false)}>Close</button></div>}>
        <div className="space-y-3 px-4 pb-5 text-[15px] leading-5 text-ab-text">
          <Banner tone="warn" title="Card payments are not connected yet">Alienbook has no payment provider at the moment, so you cannot add a card or top up here. No card details are collected and nothing is charged to you.</Banner>
          <p>Until payments are connected, the only way to fund an ad account is a credit granted by the Alienbook team (for example a launch or promotional credit). Every credit appears in your ledger with its reason.</p>
          <p className="text-[13px] text-ab-muted">Contact support to ask about a credit for {biz.name}.</p>
        </div>
      </Modal>
      <Modal open={cap != null} onClose={() => setCap(null)} title="Account spend cap" width={480}
        footer={<div className="flex items-center justify-end gap-2">{err ? <p role="alert" className="mr-auto text-[13px] text-ab-danger">{err}</p> : null}<button className={btnGhost} onClick={() => setCap(null)}>Cancel</button><button className={btnPrimary} disabled={busy} onClick={saveCap}>Save</button></div>}>
        <div className="px-4 pb-4"><Field label="Maximum total spend (USD)" hint={`All campaigns stop when the account has spent this much in total. Spent so far: ${money(b.spent_cents)}. Leave empty for no cap.`}>
          <input inputMode="decimal" value={cap ?? ""} onChange={(e) => setCap(e.target.value)} className={inputCls} placeholder="No cap" /></Field></div>
      </Modal>
      <Modal open={!!details} onClose={() => setDetails(null)} title="Billing details"
        footer={<div className="flex items-center justify-end gap-2">{err ? <p role="alert" className="mr-auto text-[13px] text-ab-danger">{err}</p> : null}<button className={btnGhost} onClick={() => setDetails(null)}>Cancel</button><button className={btnPrimary} disabled={busy} onClick={saveDetails}>Save</button></div>}>
        {details ? (
          <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2">
            {"name" in details ? <Field label="Business name" hint="Shown next to “Sponsored”."><input value={details.name} maxLength={80} onChange={(e) => setDetails({ ...details, name: e.target.value })} className={inputCls} /></Field> : null}
            <Field label="Legal name"><input value={details.legal_name} maxLength={120} onChange={(e) => setDetails({ ...details, legal_name: e.target.value })} className={inputCls} /></Field>
            <Field label="Billing email"><input type="email" value={details.billing_email} maxLength={200} onChange={(e) => setDetails({ ...details, billing_email: e.target.value })} className={inputCls} /></Field>
            <Field label="Country"><input value={details.country} maxLength={60} onChange={(e) => setDetails({ ...details, country: e.target.value })} className={inputCls} /></Field>
            <Field label="Billing address"><textarea rows={2} value={details.billing_address} maxLength={500} onChange={(e) => setDetails({ ...details, billing_address: e.target.value })} className={`${inputCls} h-auto py-2`} /></Field>
            <Field label="Tax ID"><input value={details.tax_id} maxLength={40} onChange={(e) => setDetails({ ...details, tax_id: e.target.value })} className={inputCls} /></Field>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
