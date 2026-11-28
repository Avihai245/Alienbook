"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Globe, Megaphone, Plus, Store, UserPlus } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { DB_SPECIES } from "@/features/species/tribes";
import { SPECIES, speciesKeyFromName } from "@/features/species/species";
import { errMessage, useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { Notice, ScreenHeader, SignInPrompt, Skeleton, TabBar } from "@/features/extras/shared/ui";
import {
  accountStats, campaignStats, createCampaign, deleteCampaign, estimateReach, listMyCampaigns, setPaused, submitForReview,
  type Campaign, type CampaignStatus, type Draft, type Objective, type Stats,
} from "./api";

type TabKey = "overview" | "campaigns" | "create";
const GOALS: { key: string; objective: Objective; icon: typeof Globe; t: string; b: string; cta: string; ph: string }[] = [
  { key: "traffic", objective: "traffic", icon: Globe, t: "Get website visits", b: "Send people to your website or link.", cta: "Learn more", ph: "https://" },
  { key: "profile", objective: "followers", icon: UserPlus, t: "Grow my page or profile", b: "Get more followers and attention for who you are.", cta: "Follow", ph: "/profile/yourhandle" },
  { key: "post", objective: "engagement", icon: Megaphone, t: "Promote an announcement", b: "Share news, an event or an offer with the community.", cta: "See more", ph: "https://" },
  { key: "business", objective: "conversions", icon: Store, t: "Promote my business", b: "Local or online. Put your product in front of new people.", cta: "Shop now", ph: "https://" },
];
const STATUS: Record<CampaignStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-ab-surf2 text-ab-text2" }, pending: { label: "In review", cls: "bg-[#4a9eff]/15 text-[#4a9eff]" },
  active: { label: "Approved · not serving", cls: "bg-ab-accent/15 text-ab-ink" }, paused: { label: "Paused", cls: "bg-[#e6b84a]/15 text-[#e6b84a]" },
  ended: { label: "Ended", cls: "bg-ab-surf2 text-ab-muted" }, rejected: { label: "Rejected", cls: "bg-ab-danger/15 text-ab-danger" },
};
const money = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const goalOf = (o: Objective) => GOALS.find((g) => g.objective === o) ?? GOALS[0];
const EMPTY: Draft = { objective: "traffic", species: null, brand: "", headline: "", body: "", url: "", cta: "Learn more", dailyCents: 2000, days: 7 };

export function AdsManager() {
  const { user, profile } = useAuth();
  const live = useFeatureFlag("features.ads", false);
  const [tab, setTab] = useState<TabKey>("overview");
  const camps = useAsync(() => (user ? listMyCampaigns() : Promise.resolve([] as Campaign[])), [user?.id]);
  const list = camps.data ?? [];
  if (!user) return (
    <main className="min-h-screen border-ab-line md:border-x"><ScreenHeader title="Ads Manager" sub="Reach people on Alienbook in a few clicks." />
      <div className="p-4"><BetaBanner live={live} /></div>
      <SignInPrompt title="Advertise on Alienbook" body="Sign in to draft campaigns and submit them for review." next="/ads" /></main>
  );
  return (
    <main className="@container min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Ads Manager" sub="Reach people on Alienbook in a few clicks."
        right={<button onClick={() => setTab("create")} className="flex h-10 items-center gap-1.5 rounded-full bg-ab-accent px-5 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Plus className="h-4 w-4" strokeWidth={2.5} />New campaign</button>}>
        <TabBar<TabKey> label="Ads sections" active={tab} onPick={setTab} tabs={[{ key: "overview", label: "Overview" }, { key: "campaigns", label: `Campaigns (${list.length})` }, { key: "create", label: "Create" }]} />
      </ScreenHeader>
      <div className="px-4 pt-4"><BetaBanner live={live} /></div>
      {camps.error ? <EmptyState tone="error" title="Campaigns didn't load" body={camps.error} action="Try again" onAction={camps.reload} />
        : tab === "overview" ? <Overview owner={user.id} list={list} loading={camps.loading && !camps.data} onCreate={() => setTab("create")} />
        : tab === "campaigns" ? <Campaigns list={list} loading={camps.loading && !camps.data} reload={camps.reload} onCreate={() => setTab("create")} />
        : <Create brand={profile?.display_name ?? ""} onDone={() => { camps.reload(); setTab("campaigns"); }} />}
    </main>
  );
}

function BetaBanner({ live }: { live: boolean | null }) {
  if (live) return <Notice title="Ads are in private beta">Billing isn&apos;t connected, so approved campaigns are not charged.</Notice>;
  return <Notice tone="warn" title="Ads are in private beta — campaigns won't serve">You can draft campaigns and submit them for review, but no ads are shown anywhere on Alienbook and nothing is billed. All numbers below are real counts, so they stay at zero.</Notice>;
}

function Overview({ owner, list, loading, onCreate }: { owner: string; list: Campaign[]; loading: boolean; onCreate: () => void }) {
  const st = useAsync(() => accountStats(owner), [owner, list.length]);
  const per = useAsync(async () => Promise.all(list.map(async (c) => [c.id, await campaignStats(c.id)] as const)), [list.map((c) => c.id).join()]);
  const s = st.data;
  const kpis: [string, string, string][] = [
    ["In review", String(list.filter((c) => c.status === "pending").length), `${list.length} total`],
    ["Impressions", (s?.impressions ?? 0).toLocaleString("en-US"), `${(s?.reach ?? 0).toLocaleString("en-US")} reached`],
    ["Clicks", (s?.clicks ?? 0).toLocaleString("en-US"), s && s.impressions ? `${((s.clicks / s.impressions) * 100).toFixed(1)}% CTR` : "No impressions"],
    ["Spend", money(s?.spend_cents ?? 0), "Nothing billed"],
  ];
  const max = Math.max(1, ...(per.data ?? []).map(([, x]) => x.impressions));
  return (
    <div className="p-4">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        {kpis.map(([l, v, sub]) => <div key={l} className="min-w-0 rounded-2xl border border-ab-line bg-ab-surf p-4"><p className="text-[12px] font-semibold uppercase tracking-wider text-ab-muted">{l}</p>{st.loading && !s ? <Skeleton className="mt-2 h-8" /> : <p className="mt-1 text-[28px] font-extrabold leading-8 tabular-nums text-ab-text">{v}</p>}<p className="truncate text-[12px] text-ab-muted">{sub}</p></div>)}
      </div>
      {loading ? <Skeleton className="mt-4 h-40" /> : list.length ? (
        <div className="mt-4 rounded-2xl border border-ab-line p-4">
          <p className="text-[15px] font-extrabold text-ab-text">Impressions by campaign</p>
          <ul className="mt-3 space-y-3">
            {list.map((c) => { const x = per.data?.find(([id]) => id === c.id)?.[1]; return (
              <li key={c.id}><div className="flex justify-between gap-3 text-[13px]"><span className="truncate font-semibold text-ab-text">{c.ad_creatives[0]?.headline ?? c.name}</span><span className="shrink-0 tabular-nums text-ab-muted">{(x?.impressions ?? 0).toLocaleString("en-US")}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-ab-surf2"><div className="h-full rounded-full bg-ab-accent" style={{ width: `${((x?.impressions ?? 0) / max) * 100}%` }} /></div></li>
            ); })}
          </ul>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-ab-line bg-ab-surf px-6 py-10 text-center">
          <p className="text-[24px] font-extrabold text-ab-text">Put something in front of people</p>
          <p className="mx-auto mt-2 max-w-[420px] text-[15px] leading-6 text-ab-muted">Promote a business, a page, a post or an idea. Pick a goal, write your ad and submit it for review.</p>
          <div className="mx-auto mt-5 grid max-w-[560px] gap-2 @xl:grid-cols-2">{GOALS.map((g) => <button key={g.key} onClick={onCreate} className="rounded-xl border border-ab-line2 p-3 text-left hover:border-ab-accent"><p className="text-[14px] font-bold text-ab-text">{g.t}</p><p className="mt-0.5 text-[12px] leading-4 text-ab-muted">{g.b}</p></button>)}</div>
        </div>
      )}
    </div>
  );
}

function Campaigns({ list, loading, reload, onCreate }: { list: Campaign[]; loading: boolean; reload: () => void; onCreate: () => void }) {
  const [del, setDel] = useState<Campaign | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (id: string, fn: () => Promise<unknown>, ok: string) => { setBusy(id); try { await fn(); toast(ok); reload(); } catch (e) { toast.error("Couldn't update the campaign", errMessage(e)); } finally { setBusy(null); } };
  if (loading) return <div className="space-y-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-28" />)}</div>;
  if (!list.length) return <div className="px-6 py-14 text-center"><p className="text-[22px] font-extrabold text-ab-text">No campaigns yet</p><button onClick={onCreate} className="mt-4 h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Create your first</button></div>;
  return (
    <ul className="mt-2 border-t border-ab-line">
      {list.map((c) => <CampaignRow key={c.id} c={c} busy={busy === c.id}
        onSubmit={() => run(c.id, () => submitForReview(c.id), "Submitted for review")}
        onPause={(p) => run(c.id, () => setPaused(c.id, p), p ? "Paused" : "Resumed")}
        onDelete={() => setDel(c)} />)}
      <ConfirmDialog open={!!del} onClose={() => setDel(null)} title="Delete this campaign?" body="Its ad, targeting and stats are removed for good." confirmLabel="Delete" danger
        onConfirm={async () => { if (!del) return; try { await deleteCampaign(del.id); toast("Campaign deleted"); reload(); } catch (e) { toast.error("Couldn't delete", errMessage(e)); } }} />
    </ul>
  );
}

function CampaignRow({ c, busy, onSubmit, onPause, onDelete }: { c: Campaign; busy: boolean; onSubmit: () => void; onPause: (p: boolean) => void; onDelete: () => void }) {
  const st = useAsync<Stats>(() => campaignStats(c.id), [c.id, c.status]);
  const cr = c.ad_creatives[0];
  const g = goalOf(c.objective);
  const aud = c.ad_targeting?.species?.length ? c.ad_targeting.species.map((s) => SPECIES[speciesKeyFromName(s)]?.name ?? s).join(", ") : "Everyone";
  const x = st.data;
  return (
    <li className="flex gap-3 border-b border-ab-line px-4 py-4">
      <span className="mt-0.5 flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ab-surf2 text-ab-ink"><g.icon className="h-6 w-6" strokeWidth={1.75} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><p className="min-w-0 truncate text-[16px] font-bold text-ab-text">{cr?.headline ?? c.name}</p><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span></div>
        <p className="mt-0.5 text-[13px] text-ab-muted">{g.t} · {money(c.daily_budget_cents)}/day planned · {aud}</p>
        {c.ad_reviews?.decision === "rejected" && c.ad_reviews.reason ? <p className="mt-1 text-[13px] text-ab-danger">Review: {c.ad_reviews.reason}</p> : null}
        <div className="mt-2 grid grid-cols-3 gap-2 text-[13px] text-ab-muted">
          <span><b className="block text-[16px] tabular-nums text-ab-text">{(x?.impressions ?? 0).toLocaleString("en-US")}</b>Impressions</span>
          <span><b className="block text-[16px] tabular-nums text-ab-text">{(x?.clicks ?? 0).toLocaleString("en-US")}</b>Clicks</span>
          <span><b className="block text-[16px] tabular-nums text-ab-text">{x && x.impressions ? `${((x.clicks / x.impressions) * 100).toFixed(1)}%` : "—"}</b>CTR</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {["draft", "rejected"].includes(c.status) ? <button disabled={busy} onClick={onSubmit} className="h-8 rounded-full bg-ab-accent px-3.5 text-[13px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">Submit for review</button> : null}
          {["active", "pending"].includes(c.status) ? <button disabled={busy} onClick={() => onPause(true)} className="h-8 rounded-full border border-ab-line2 px-3.5 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Pause</button> : null}
          {c.status === "paused" ? <button disabled={busy} onClick={() => onPause(false)} className="h-8 rounded-full border border-ab-line2 px-3.5 text-[13px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Resume</button> : null}
          <button onClick={onDelete} className="h-8 rounded-full px-3 text-[13px] font-bold text-ab-danger hover:bg-ab-danger/10">Delete</button>
        </div>
      </div>
    </li>
  );
}

function Create({ brand, onDone }: { brand: string; onDone: () => void }) {
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState(GOALS[0]);
  const [d, setD] = useState<Draft>({ ...EMPTY, brand });
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const reach = useAsync(() => estimateReach(d.species), [d.species]);
  useEffect(() => { set({ objective: goal.objective, cta: goal.cta }); }, [goal]);
  const urlOk = useMemo(() => !d.url || /^https:\/\/\S{3,}$/.test(d.url) || /^\/[A-Za-z0-9/_@.-]{0,199}$/.test(d.url), [d.url]);
  const canNext = step === 3 ? d.headline.trim().length > 0 && d.url.trim().length > 0 && urlOk : true;
  const save = async (submit: boolean) => {
    if (!user) return;
    setBusy(true);
    try {
      const id = await createCampaign(user.id, { ...d, headline: d.headline.trim(), body: d.body.trim(), url: d.url.trim() });
      if (submit) await submitForReview(id);
      toast(submit ? "Submitted for review" : "Draft saved", "It won't serve while ads are in private beta.");
      onDone();
    } catch (e) { toast.error("Couldn't save the campaign", errMessage(e)); }
    finally { setBusy(false); }
  };
  const steps = ["Goal", "Audience", "Creative", "Budget"];
  const field = "h-12 w-full rounded-xl border border-ab-line2 bg-transparent px-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent";
  return (
    <div className="grid gap-5 p-4 @3xl:grid-cols-[1fr_340px]">
      <div className="min-w-0">
        <ol className="mb-4 flex items-center gap-2">{steps.map((s, i) => <li key={s} className="flex flex-1 flex-col gap-1" aria-current={step === i + 1 ? "step" : undefined}><span className={`h-1 rounded-full ${step > i ? "bg-ab-accent" : "bg-ab-line"}`} /><span className={`text-[12px] font-semibold ${step === i + 1 ? "text-ab-text" : "text-ab-muted"}`}>{s}</span></li>)}</ol>
        {step === 1 ? (<><p className="text-[22px] font-extrabold text-ab-text">What do you want to achieve?</p><div className="mt-3 grid gap-2.5">{GOALS.map((g) => <button key={g.key} aria-pressed={goal.key === g.key} onClick={() => { setGoal(g); setStep(2); }} className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition-colors ${goal.key === g.key ? "border-ab-accent bg-ab-accent/10" : "border-ab-line hover:border-ab-line2"}`}><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><g.icon className="h-5 w-5" strokeWidth={2} /></span><span className="min-w-0 flex-1"><span className="block text-[16px] font-bold text-ab-text">{g.t}</span><span className="block text-[13px] leading-[18px] text-ab-muted">{g.b}</span></span></button>)}</div></>) : null}
        {step === 2 ? (<><p className="text-[22px] font-extrabold text-ab-text">Who should see it?</p><p className="mt-1 text-[14px] text-ab-muted">Reach everyone, or focus on one lineage.</p>
          <label htmlFor="ad-sp" className="sr-only">Lineage</label>
          <select id="ad-sp" value={d.species ?? ""} onChange={(e) => set({ species: e.target.value || null })} className="mt-3 h-12 w-full rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[15px] text-ab-text"><option value="">All lineages</option>{DB_SPECIES.map((s) => <option key={s} value={s}>{SPECIES[speciesKeyFromName(s)]?.name ?? s}</option>)}</select>
          <p className="mt-3 text-[14px] text-ab-text2">{reach.loading ? "Counting…" : `${(reach.data ?? 0).toLocaleString("en-US")} real, active beings match today.`}</p>
          <p className="mt-5 text-[13px] font-semibold text-ab-text">Placement</p><p className="mt-1 rounded-xl border border-ab-line bg-ab-surf p-3 text-[14px] text-ab-muted">Home feed, between posts, labeled as Ad. Nothing serves while ads are in private beta.</p></>) : null}
        {step === 3 ? (<><p className="text-[22px] font-extrabold text-ab-text">Create your ad</p><div className="mt-3 space-y-3">
          <label className="block"><span className="sr-only">Business or page name</span><input value={d.brand} onChange={(e) => set({ brand: e.target.value.slice(0, 80) })} placeholder="Business or page name" className={field} /></label>
          <label className="block"><span className="sr-only">Headline</span><input value={d.headline} onChange={(e) => set({ headline: e.target.value.slice(0, 60) })} maxLength={60} placeholder="Headline" className={field} /></label>
          <label className="block"><span className="sr-only">Ad text</span><textarea value={d.body} onChange={(e) => set({ body: e.target.value.slice(0, 240) })} rows={3} maxLength={240} placeholder="What do you want to tell people?" className="w-full resize-none rounded-xl border border-ab-line2 bg-transparent p-3 text-[15px] text-ab-text outline-none placeholder:text-ab-muted focus:border-ab-accent" /></label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block"><span className="sr-only">Link</span><input value={d.url} onChange={(e) => set({ url: e.target.value.slice(0, 2000) })} placeholder={goal.ph === "https://" ? "Website (https://)" : "Link, e.g. /profile/you"} aria-invalid={!urlOk} className={field} />{!urlOk ? <span className="mt-1 block text-[12px] text-ab-danger">Use a full https:// address or an Alienbook path.</span> : null}</label>
            <label className="block"><span className="sr-only">Button label</span><input value={d.cta} onChange={(e) => set({ cta: e.target.value.slice(0, 20) })} maxLength={20} placeholder="Button label" className={field} /></label>
          </div></div></>) : null}
        {step === 4 ? (<><p className="text-[22px] font-extrabold text-ab-text">Budget and schedule</p>
          <div className="mt-3 rounded-2xl border border-ab-line p-4">
            <div className="flex items-end justify-between"><label htmlFor="ad-b" className="text-[13px] font-semibold text-ab-muted">Daily budget (planned)</label><p className="text-[28px] font-extrabold tabular-nums text-ab-text">{money(d.dailyCents)}</p></div>
            <input id="ad-b" type="range" min={5} max={500} step={5} value={d.dailyCents / 100} onChange={(e) => set({ dailyCents: Number(e.target.value) * 100 })} className="mt-2 w-full" />
            <div className="mt-4 flex items-end justify-between"><p className="text-[13px] font-semibold text-ab-muted">Duration</p><p className="text-[18px] font-extrabold text-ab-text">{d.days} days</p></div>
            <div className="mt-2 flex gap-2">{[3, 7, 14, 30].map((n) => <button key={n} aria-pressed={d.days === n} onClick={() => set({ days: n })} className={`h-9 flex-1 rounded-full border text-[14px] font-semibold ${d.days === n ? "border-ab-accent bg-ab-accent/15 text-ab-ink" : "border-ab-line2 text-ab-muted"}`}>{n} days</button>)}</div>
          </div>
          <div className="mt-3 rounded-xl border border-ab-line bg-ab-surf p-3"><p className="text-[11px] uppercase tracking-wider text-ab-muted">Planned total</p><p className="text-[18px] font-extrabold tabular-nums text-ab-text">{money(d.dailyCents * d.days)}</p></div>
          <p className="mt-2 text-[12px] leading-4 text-ab-muted">Billing isn&apos;t connected, so this budget is only a plan. We don&apos;t show reach or click estimates we can&apos;t stand behind; results are counted from real views once ads serve.</p></>) : null}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setStep(Math.max(1, step - 1))} disabled={step === 1} className="h-11 rounded-full px-5 text-[15px] font-bold text-ab-muted hover:text-ab-text disabled:opacity-40">Back</button>
          {step < 4 ? <button onClick={() => canNext && setStep(step + 1)} disabled={!canNext} className="h-11 rounded-full bg-ab-accent px-7 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-40">Continue</button>
            : <div className="flex gap-2"><button disabled={busy} onClick={() => save(false)} className="h-11 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text disabled:opacity-60">Save draft</button><button disabled={busy} onClick={() => save(true)} className="h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-60">{busy ? "Saving…" : "Submit for review"}</button></div>}
        </div>
      </div>
      <div className="min-w-0 @3xl:sticky @3xl:top-[130px] @3xl:self-start">
        <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-ab-muted">Preview</p>
        <article className="rounded-2xl border border-ab-line bg-ab-bg p-4">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-surf2 text-[15px] font-bold text-ab-text">{(d.brand || "A").slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2"><p className="truncate text-[15px] font-bold text-ab-text">{d.brand || "Your brand"}</p><span className="text-[13px] text-ab-muted">Ad</span></div>
              <p className="mt-0.5 break-words text-[15px] font-bold leading-5 text-ab-text">{d.headline || "Your headline"}</p>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-5 text-ab-text">{d.body || "Your message appears here."}</p>
              <div className="mt-3 flex items-center justify-between gap-2"><p className="flex min-w-0 items-center gap-1.5 truncate text-[13px] text-ab-muted"><Megaphone className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />Promoted by {d.brand || "Your brand"}</p><span className="shrink-0 rounded-full bg-ab-text px-4 py-1.5 text-[13px] font-bold text-ab-bg">{d.cta || goal.cta}</span></div>
            </div>
          </div>
        </article>
        <p className="mt-2 text-[12px] text-ab-muted">Ads follow the <Link href="/safety" className="underline">community rules</Link> and are reviewed before they can serve.</p>
      </div>
    </div>
  );
}
