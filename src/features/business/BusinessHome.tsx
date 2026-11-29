"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { createBusiness, myBusinesses, respondInvitation, ROLES } from "./api";
import { BusinessFrame, SignedOut } from "./BusinessShell";
import { Banner, btnGhost, btnPrimary, Card, ErrorBlock, errText, Field, inputCls, Pill, Section, useAsync } from "./ui";

const roleLabel = (r: string) => ROLES.find((x) => x.key === r)?.label ?? r;

export function BusinessHome() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const q = useAsync(() => (user ? myBusinesses() : Promise.resolve(null)), [user?.id]);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  if (loading || (q.loading && !q.data && user)) return <BusinessFrame><CenterSpinner /></BusinessFrame>;
  if (!user) return <SignedOut />;
  if (q.error || !q.data) return <BusinessFrame><ErrorBlock error={q.error} onRetry={() => void q.reload()} /></BusinessFrame>;
  const { businesses, invitations, ads_live } = q.data;
  const answer = async (id: string, accept: boolean) => {
    setBusy(id);
    try {
      const r = await respondInvitation(id, accept);
      if (accept) { toast("You joined the business"); router.push(`/business/${r.business_id}`); } else { toast("Invitation declined"); await q.reload(); }
    } catch (e) { toast("That didn't work", errText(e), "error"); } finally { setBusy(null); }
  };
  const first = businesses.length === 0;
  return (
    <BusinessFrame title="Alienbook Business">
      {!ads_live ? <div className="mb-5"><Banner title="Sponsored delivery is switched off on Alienbook right now">You can set up a business, build campaigns and have them reviewed. Nothing is shown and nothing is charged until delivery is switched on.</Banner></div> : null}
      {invitations.length > 0 ? (
        <Section title="Invitations" sub="Businesses that asked you to join their team.">
          <ul className="space-y-2">
            {invitations.map((i) => (
              <li key={i.id}><Card className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1 basis-[220px]">
                  <p className="truncate text-[15px] font-bold text-ab-text">{i.business.name}</p>
                  <p className="text-[13px] text-ab-muted">As {roleLabel(i.role)}{i.invited_by ? ` · invited by @${i.invited_by.handle}` : ""}</p>
                </div>
                <button className={btnGhost} disabled={busy === i.id} onClick={() => answer(i.id, false)}>Decline</button>
                <button className={btnPrimary} disabled={busy === i.id} onClick={() => answer(i.id, true)}>Accept</button>
              </Card></li>
            ))}
          </ul>
        </Section>
      ) : null}
      {!first ? (
        <Section title="Your businesses" actions={!creating ? <button className={btnGhost} onClick={() => setCreating(true)}><Plus className="h-4 w-4" />New business</button> : null}>
          <ul className="space-y-2">
            {businesses.map((b) => (
              <li key={b.id}>
                <Link href={`/business/${b.id}`} className="flex items-center gap-3 rounded-2xl border border-ab-line bg-ab-surf p-4 transition-colors hover:bg-ab-text/[0.04]">
                  <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ab-surf2 text-[17px] font-extrabold text-ab-text">{b.name[0]?.toUpperCase()}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-bold text-ab-text">{b.name}</span><span className="block text-[13px] text-ab-muted">{roleLabel(b.role)}</span></span>
                  {b.status !== "active" ? <Pill tone="danger">{b.status}</Pill> : null}
                  <ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {first || creating ? <CreateBusiness first={first} onCancel={first ? undefined : () => setCreating(false)} onDone={(id) => router.push(`/business/${id}`)} /> : null}
    </BusinessFrame>
  );
}

function CreateBusiness({ first, onCancel, onDone }: { first: boolean; onCancel?: () => void; onDone: (id: string) => void }) {
  const [f, setF] = useState({ name: "", legal_name: "", billing_email: "", country: "", billing_address: "", tax_id: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const { name, ...details } = f; const r = await createBusiness(name, details); onDone(r.id); }
    catch (x) { setErr(errText(x)); setBusy(false); }
  };
  return (
    <Section title={first ? "Open a business account" : "New business"}
      sub={first ? "A business holds your ad account, campaigns, billing and team — separate from your personal profile. It takes a minute and costs nothing." : undefined}>
      {first ? (
        <ol className="mb-5 grid gap-2 text-[13px] leading-[18px] text-ab-muted sm:grid-cols-4">
          {[["1", "Business account", "Name and billing details"], ["2", "Campaign", "Objective, audience, budget"], ["3", "Review", "Alienbook checks every ad"], ["4", "Delivery", "Shown as “Sponsored” in the feed"]].map(([n, t, d]) => (
            <li key={n} className="rounded-2xl border border-ab-line p-3"><span className="text-[12px] font-bold text-ab-ink">Step {n}</span><span className="block text-[14px] font-bold text-ab-text">{t}</span>{d}</li>
          ))}
        </ol>
      ) : null}
      <Card className="p-4">
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" hint="Shown to beings next to “Sponsored”."><input required minLength={2} maxLength={80} value={f.name} onChange={set("name")} className={inputCls} autoComplete="organization" /></Field>
          <Field label="Legal name (optional)" hint="Printed on invoices."><input maxLength={120} value={f.legal_name} onChange={set("legal_name")} className={inputCls} /></Field>
          <Field label="Billing email (optional)"><input type="email" maxLength={200} value={f.billing_email} onChange={set("billing_email")} className={inputCls} autoComplete="email" /></Field>
          <Field label="Country (optional)"><input maxLength={60} value={f.country} onChange={set("country")} className={inputCls} autoComplete="country-name" /></Field>
          <Field label="Billing address (optional)"><textarea maxLength={500} rows={2} value={f.billing_address} onChange={set("billing_address")} className={`${inputCls} h-auto py-2`} /></Field>
          <Field label="Tax ID (optional)"><input maxLength={40} value={f.tax_id} onChange={set("tax_id")} className={inputCls} /></Field>
          {err ? <p role="alert" className="text-[13px] text-ab-danger sm:col-span-2">{err}</p> : null}
          <div className="flex justify-end gap-2 sm:col-span-2">
            {onCancel ? <button type="button" className={btnGhost} onClick={onCancel}>Cancel</button> : null}
            <button className={btnPrimary} disabled={busy || f.name.trim().length < 2}>Create business</button>
          </div>
        </form>
      </Card>
    </Section>
  );
}
