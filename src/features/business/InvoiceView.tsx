"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { getInvoice } from "./api";
import { useBusiness } from "./BusinessShell";
import { Banner, btnGhost, btnPrimary, ErrorBlock, fmtDay, Loading, money, monthLabel, nf, useAsync } from "./ui";

/** Printable statement: an issued invoice (frozen, numbered) or the open month computed from the ledger. */
export function InvoiceView() {
  const { ctx, id, base } = useBusiness();
  const { period } = useParams<{ period: string }>();
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(period ?? "");
  const q = useAsync(() => (ok ? getInvoice(id, period) : Promise.reject({ message: "Unknown statement." })), [id, period]);
  if (!ctx.caps.billing_view) return <Banner tone="warn" title="Invoices are limited to owners, admins and finance" />;
  if (q.error) return <><ErrorBlock error={q.error} /><Link href={`${base}/billing`} className={`${btnGhost} mt-4`}>Back to billing</Link></>;
  if (!q.data) return <Loading />;
  const v = q.data; const due = v.charges_cents - v.refunds_cents;
  return (
    <div className="mx-auto max-w-[820px]">
      <div className="ab-biz-chrome mb-4 flex flex-wrap items-center gap-2">
        <Link href={`${base}/billing`} className={btnGhost}>Back to billing</Link><span className="flex-1" />
        <button className={btnPrimary} onClick={() => window.print()}><Printer className="h-4 w-4" />Print or save as PDF</button>
      </div>
      <article className="rounded-2xl border border-ab-line bg-ab-surf p-5 text-ab-text print:border-0 print:bg-white print:p-0 print:text-black sm:p-8" data-testid="invoice">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-[23px] font-extrabold leading-7">{v.status === "issued" ? "Invoice" : "Statement"}</p>
            <p className="mt-1 text-[14px]">{v.status === "issued" ? <>No. <span className="font-bold">{v.number}</span> · issued {fmtDay(v.issued_at)}</> : "Open month — not final. An invoice is issued when the month closes."}</p>
            <p className="text-[14px]">Period: {fmtDay(v.period_start)} – {fmtDay(v.period_end)} (UTC)</p></div>
          <div className="text-right text-[14px]"><p className="font-bold">Alienbook Ads</p><p>Sponsored delivery on Alienbook</p></div>
        </header>
        <section className="mt-6 text-[14px]"><p className="text-[12px] font-bold uppercase tracking-wide opacity-70">Bill to</p>
          <p className="font-bold">{v.bill_to.legal_name || v.bill_to.name || ctx.business.name}</p>
          {v.bill_to.legal_name && v.bill_to.name ? <p>{v.bill_to.name}</p> : null}
          {v.bill_to.billing_address ? <p className="whitespace-pre-wrap">{v.bill_to.billing_address}</p> : null}
          {v.bill_to.country ? <p>{v.bill_to.country}</p> : null}{v.bill_to.tax_id ? <p>Tax ID: {v.bill_to.tax_id}</p> : null}{v.bill_to.billing_email ? <p>{v.bill_to.billing_email}</p> : null}
        </section>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-[14px]">
            <caption className="sr-only">{monthLabel(v.period_start)} charges</caption>
            <thead><tr className="border-b border-ab-line text-[12px] font-bold uppercase tracking-wide opacity-70"><th scope="col" className="py-2 pr-2">Description</th><th scope="col" className="px-2 py-2 text-right">Impressions</th><th scope="col" className="px-2 py-2 text-right">Clicks</th><th scope="col" className="py-2 pl-2 text-right">Amount</th></tr></thead>
            <tbody>
              {v.lines.length === 0 ? <tr><td colSpan={4} className="py-4 opacity-70">No charges in this period.</td></tr> : v.lines.map((l, i) => (
                <tr key={i} className="border-b border-ab-line"><td className="break-words py-2 pr-2">{l.description}</td><td className="px-2 py-2 text-right tabular-nums">{l.campaign_id ? nf(l.impressions) : ""}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{l.campaign_id ? nf(l.clicks) : ""}</td><td className="py-2 pl-2 text-right tabular-nums">{money(l.amount_cents, v.currency)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row" colSpan={3} className="pt-3 text-right font-bold">Total for the period</th><td className="pt-3 text-right text-[16px] font-extrabold tabular-nums" data-testid="invoice-total">{money(due, v.currency)}</td></tr>
              <tr><th scope="row" colSpan={3} className="text-right font-normal">Paid from prepaid balance</th><td className="text-right tabular-nums">−{money(due, v.currency)}</td></tr>
              <tr><th scope="row" colSpan={3} className="text-right font-bold">Amount due</th><td className="text-right font-bold tabular-nums">{money(0, v.currency)}</td></tr>
            </tfoot>
          </table>
        </div>
        <section className="mt-6 grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-2">
          <p className="text-[12px] font-bold uppercase tracking-wide opacity-70 sm:col-span-2">Prepaid balance</p>
          {([["Opening balance", v.opening_balance_cents], ["Credits added", v.credits_cents], ["Charges", -v.charges_cents], ["Refunds", v.refunds_cents], ["Adjustments", v.adjustments_cents], ["Closing balance", v.closing_balance_cents]] as [string, number][]).map(([k, n]) => (
            <p key={k} className="flex justify-between gap-3 border-b border-ab-line py-1"><span>{k}</span><span className="tabular-nums">{n < 0 ? "−" : ""}{money(Math.abs(n), v.currency)}</span></p>
          ))}
        </section>
        <p className="mt-6 text-[12px] leading-4 opacity-70">Amounts in USD. Charges are the delivery posted to the ledger in this period; taxes are not calculated by Alienbook at this time. This document is generated from the append-only billing ledger of the account.</p>
      </article>
    </div>
  );
}
