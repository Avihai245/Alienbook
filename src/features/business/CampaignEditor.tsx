"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Eye, MousePointerClick } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { EMPTY_TARGETING, getCampaign, listAudiences, saveAd, saveAudience, saveCampaign, submitCampaign, type AdDraft, type Audience, type Objective, type Targeting } from "./api";
import { AdEditor, adProblem, EMPTY_AD, toPreview } from "./AdEditor";
import { AudienceFields, describeTargeting, ReachEstimate } from "./AudienceFields";
import { useBusiness } from "./BusinessShell";
import { SponsoredCard } from "./SponsoredCard";
import { Banner, btnGhost, btnPrimary, Card, count, ErrorBlock, errText, Field, inputCls, Loading, money, Section, selectCls } from "./ui";

type Form = { name: string; objective: Objective; targeting: Targeting; daily: string; lifetime: string; bid: string; start: string; end: string };
const today = () => new Date().toISOString().slice(0, 10);
const cents = (usd: string) => Math.round(Number(usd) * 100);
const OBJECTIVES: { key: Objective; icon: typeof Eye; title: string; body: string; pay: string }[] = [
  { key: "awareness", icon: Eye, title: "Awareness", body: "Show your ad to as many beings in your audience as possible.", pay: "You pay per 1,000 impressions (CPM)." },
  { key: "traffic", icon: MousePointerClick, title: "Traffic", body: "Send beings to your website or to a page on Alienbook.", pay: "You pay only when someone clicks (CPC)." },
];

export function CampaignEditor() {
  const { ctx, id, base, reload } = useBusiness();
  const { cid } = useParams<{ cid?: string }>();
  const router = useRouter();
  const editing = !!cid;
  const steps = editing ? ["Objective", "Audience", "Budget & schedule", "Review"] : ["Objective", "Audience", "Budget & schedule", "Ad", "Review"];
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Form>({ name: "", objective: "awareness", targeting: EMPTY_TARGETING, daily: "20.00", lifetime: "", bid: "5.00", start: today(), end: "" });
  const [ad, setAd] = useState<AdDraft>(EMPTY_AD);
  const [audiences, setAudiences] = useState<Audience[]>([]);
  const [saveAud, setSaveAud] = useState(""), [picked, setPicked] = useState("");
  const [loaded, setLoaded] = useState(!editing), [loadErr, setLoadErr] = useState<unknown>(null);
  const [started, setStarted] = useState(false), [delivered, setDelivered] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null), [createdAd, setCreatedAd] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);

  useEffect(() => { void listAudiences(id).then(setAudiences).catch(() => undefined); }, [id]);
  useEffect(() => {
    if (!cid) return;
    getCampaign(cid).then((d) => {
      const c = d.campaign;
      setF({ name: c.name, objective: c.objective === "traffic" ? "traffic" : "awareness",
        targeting: d.targeting ? { species: d.targeting.species, hashtags: d.targeting.hashtags, locations: d.targeting.locations, communities: d.targeting.communities.map((x) => x.id) } : EMPTY_TARGETING,
        daily: (c.daily_budget_cents / 100).toFixed(2), lifetime: c.lifetime_budget_cents ? (c.lifetime_budget_cents / 100).toFixed(2) : "", bid: (c.bid_cents / 100).toFixed(2),
        start: c.start_date?.slice(0, 10) ?? today(), end: c.end_date?.slice(0, 10) ?? "" });
      setStarted(!!c.start_date && new Date(c.start_date) <= new Date()); setDelivered(c.impressions > 0); setLoaded(true);
    }).catch(setLoadErr);
  }, [cid]);

  if (!ctx.caps.manage_ads) return <Banner tone="warn" title="Your role can view campaigns but not change them">Ask an owner or admin of this business for the Advertiser role.</Banner>;
  if (loadErr) return <ErrorBlock error={loadErr} />;
  if (!loaded) return <Loading />;

  const isCpc = f.objective === "traffic";
  const minBid = isCpc ? ctx.limits.min_cpc_cents : ctx.limits.min_cpm_cents;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const pickObjective = (o: Objective) => setF((x) => ({ ...x, objective: o, bid: o === x.objective ? x.bid : o === "traffic" ? "0.30" : "5.00" }));
  const problems = [
    !f.name.trim() ? "Give the campaign a name." : null,
    null,
    !(cents(f.daily) >= 100) ? "The daily budget must be at least $1.00."
      : f.lifetime && cents(f.lifetime) < cents(f.daily) ? "The total budget must be at least the daily budget."
      : !(cents(f.bid) >= minBid) ? `The bid must be at least ${money(minBid)}.`
      : isCpc && cents(f.bid) > cents(f.daily) ? "The bid cannot be higher than the daily budget."
      : f.end && f.end < (f.start || today()) ? "The end date must be after the start date."
      : f.end && f.end < today() ? "The end date is in the past." : null,
    ...(editing ? [] : [adProblem(ad)]),
    null,
  ];
  const problem = problems[step] ?? null;
  const last = step === steps.length - 1;
  const firstBad = problems.findIndex((p) => p);
  const buys = cents(f.daily) > 0 && cents(f.bid) > 0 ? Math.floor(isCpc ? cents(f.daily) / cents(f.bid) : (cents(f.daily) / cents(f.bid)) * 1000) : 0;

  const save = async (submit: boolean) => {
    if (firstBad >= 0) { setStep(firstBad); return; }
    setBusy(true); setErr(null);
    try {
      // A start date of today (or one that already passed on a running campaign) keeps "now"/the original moment.
      const start = f.start > today() ? `${f.start}T00:00:00Z` : null;
      const r = await saveCampaign(id, cid ?? createdId, { name: f.name.trim(), objective: f.objective, daily_budget_cents: cents(f.daily), lifetime_budget_cents: f.lifetime ? cents(f.lifetime) : 0,
        bid_cents: cents(f.bid), start_date: start, end_date: f.end ? `${f.end}T23:59:59Z` : null, targeting: f.targeting });
      setCreatedId(r.id);
      if (!editing) { const a = await saveAd(r.id, createdAd, ad); setCreatedAd(a.id); }
      if (saveAud.trim()) await saveAudience(id, null, saveAud.trim(), f.targeting).catch((e) => toast("The audience wasn't saved", errText(e), "error"));
      if (submit) { await submitCampaign(r.id); toast("Submitted for review", "We'll notify you when the ad is reviewed."); } else toast(editing ? "Campaign saved" : "Draft saved");
      void reload();
      router.push(`${base}/campaigns/${r.id}`);
    } catch (e) { setErr(errText(e)); setBusy(false); }
  };

  return (
    <Section title={editing ? "Edit campaign" : "New campaign"}>
      <ol aria-label="Steps" className="ab-noscroll mb-5 flex gap-1.5 overflow-x-auto">
        {steps.map((s, i) => (
          <li key={s} className="shrink-0">
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} disabled={i > step && problems.slice(0, i).some((p) => p)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors disabled:opacity-50 ${i === step ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>
              {i < step && !problems[i] ? <Check className="h-3.5 w-3.5" aria-hidden /> : <span aria-hidden>{i + 1}</span>}{s}
            </button>
          </li>
        ))}
      </ol>

      <Card className="p-4 sm:p-5">
        {steps[step] === "Objective" ? (
          <div className="space-y-5">
            <Field label="Campaign name" hint="Only your team sees this."><input value={f.name} maxLength={80} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="Spring launch" autoFocus /></Field>
            <fieldset disabled={delivered}>
              <legend className="mb-2 text-[13px] font-semibold text-ab-muted">What should this campaign achieve?</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                {OBJECTIVES.map((o) => {
                  const on = f.objective === o.key;
                  return (
                    <button key={o.key} type="button" role="radio" aria-checked={on} onClick={() => pickObjective(o.key)}
                      className={`rounded-2xl border p-4 text-left transition-colors disabled:opacity-60 ${on ? "border-ab-accent bg-ab-accent/[0.08]" : "border-ab-line2 hover:bg-ab-text/[0.04]"}`}>
                      <o.icon className="h-6 w-6 text-ab-ink" strokeWidth={1.75} aria-hidden />
                      <span className="mt-2 block text-[16px] font-bold text-ab-text">{o.title}</span>
                      <span className="mt-0.5 block text-[14px] leading-5 text-ab-muted">{o.body}</span>
                      <span className="mt-2 block text-[13px] font-semibold text-ab-text">{o.pay}</span>
                    </button>
                  );
                })}
              </div>
              {delivered ? <p className="mt-2 text-[12px] text-ab-muted">The objective cannot change after delivery started.</p> : null}
            </fieldset>
          </div>
        ) : steps[step] === "Audience" ? (
          <div className="space-y-5">
            {audiences.length > 0 ? (
              <Field label="Start from a saved audience">
                <select className={`${selectCls} w-full`} value={picked} onChange={(e) => { setPicked(e.target.value); const a = audiences.find((x) => x.id === e.target.value); if (a) set("targeting", { species: a.species, communities: a.communities, hashtags: a.hashtags, locations: a.locations }); }}>
                  <option value="">Choose…</option>{audiences.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
            ) : null}
            <AudienceFields business={id} value={f.targeting} onChange={(t) => set("targeting", t)} />
            <Field label="Save this audience for later (optional)" hint="Give it a name to reuse it in other campaigns."><input value={saveAud} maxLength={60} onChange={(e) => setSaveAud(e.target.value)} className={inputCls} placeholder="e.g. Pleiadian meditators" /></Field>
          </div>
        ) : steps[step] === "Budget & schedule" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Daily budget (USD)" hint="The most this campaign can spend per UTC day. Spending is paced evenly through the day."><input inputMode="decimal" value={f.daily} onChange={(e) => set("daily", e.target.value)} className={inputCls} /></Field>
            <Field label="Total budget (USD, optional)" hint="The campaign stops for good when this is spent."><input inputMode="decimal" value={f.lifetime} onChange={(e) => set("lifetime", e.target.value)} className={inputCls} placeholder="No limit" /></Field>
            <Field label={isCpc ? "Bid per click (USD)" : "Bid per 1,000 impressions (USD)"} hint={`Minimum ${money(minBid)}. Higher bids and ads people click are shown first. You are charged your bid.`}><input inputMode="decimal" value={f.bid} onChange={(e) => set("bid", e.target.value)} className={inputCls} /></Field>
            <div className="rounded-2xl border border-ab-line p-4 text-[13px] leading-[18px] text-ab-muted">
              <p className="text-[13px] font-semibold text-ab-muted">What the budget buys</p>
              <p className="mt-1 text-[20px] font-extrabold leading-7 text-ab-text">up to {count(buys, isCpc ? "click" : "impression")} / day</p>
              <p className="mt-1">Arithmetic from your budget and bid — not a forecast. One being sees a campaign at most {ctx.limits.frequency_cap} times a day.</p>
            </div>
            <Field label="Start date (UTC)" hint={started ? "Already started." : "Delivery also needs an approved ad and funds."}><input type="date" value={f.start} min={started ? undefined : today()} disabled={started} onChange={(e) => set("start", e.target.value)} className={inputCls} /></Field>
            <Field label="End date (UTC, optional)" hint="Runs until you pause it when empty."><input type="date" value={f.end} min={f.start || today()} onChange={(e) => set("end", e.target.value)} className={inputCls} /></Field>
          </div>
        ) : steps[step] === "Ad" ? (
          <AdEditor value={ad} onChange={setAd} advertiser={ctx.business.name} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <dl className="space-y-3 text-[14px]">
              {([["Campaign", f.name], ["Objective", isCpc ? "Traffic — pay per click" : "Awareness — pay per 1,000 impressions"], ["Audience", describeTargeting(f.targeting)],
                ["Budget", `${money(cents(f.daily))} per day${f.lifetime ? ` · ${money(cents(f.lifetime))} total` : ""}`], ["Bid", `${money(cents(f.bid))} ${isCpc ? "per click" : "per 1,000 impressions"}`],
                ["Schedule", `${f.start > today() ? f.start : started ? "Running" : "Starts when approved"}${f.end ? ` → ${f.end}` : " · no end date"}`]] as [string, string][]).map(([k, v]) => (
                <div key={k}><dt className="text-[13px] font-semibold text-ab-muted">{k}</dt><dd className="break-words text-ab-text">{v}</dd></div>
              ))}
              <ReachEstimate business={id} value={f.targeting} />
            </dl>
            <div>
              {!editing ? <><p className="mb-1 text-[13px] font-semibold text-ab-muted">Your ad</p><div className="overflow-hidden rounded-2xl border border-ab-line bg-ab-bg"><SponsoredCard ad={toPreview(ad, ctx.business.name)} preview /></div></> : null}
              <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] leading-[18px] text-ab-muted">
                <li>Every ad is reviewed by Alienbook before anyone sees it. Editing an approved ad sends it back to review.</li>
                <li>Delivery is charged to the prepaid balance of this business{ctx.has_funds ? "" : " — the balance is currently empty, so nothing will be shown until it is funded"}.</li>
                <li>Ads appear in the feed with a “Sponsored” label and never change the order of organic posts.</li>
              </ul>
            </div>
          </div>
        )}
        {problem || err ? <p role="alert" className="mt-4 text-[13px] text-ab-danger">{err ?? problem}</p> : null}
      </Card>

      {/* right padding keeps the actions clear of the shell's floating Ali/Chat buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2 md:pr-[72px]">
        <Link href={editing ? `${base}/campaigns/${cid}` : `${base}/campaigns`} className={btnGhost}>Cancel</Link>
        <span className="flex-1" />
        {step > 0 ? <button type="button" className={btnGhost} onClick={() => setStep(step - 1)}>Back</button> : null}
        {!last ? <button type="button" className={btnPrimary} disabled={!!problem} onClick={() => setStep(step + 1)}>Continue</button> : editing ? (
          <button type="button" className={btnPrimary} disabled={busy} onClick={() => save(false)}>Save changes</button>
        ) : (
          <>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => save(false)}>Save as draft</button>
            <button type="button" className={btnPrimary} disabled={busy} onClick={() => save(true)}>Submit for review</button>
          </>
        )}
      </div>
    </Section>
  );
}
