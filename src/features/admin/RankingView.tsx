"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { rankingConfig, rankingHealth, rankingPreview, rankingRecompute, setRanking } from "./api";
import { Card, Chips, Empty, ErrorBlock, Loading, NoAccess, Pill, ReasonDialog, Section, Stat, btnGhost, btnPrimary, fmtDateTime, inputCls, nf, useAsync } from "./ui";
import type { RankingParam, RankingPreviewItem } from "./types";

// Plain-language explanation per parameter group (group names come from the database).
const GROUP_HELP: Record<string, string> = {
  "Engagement weights": "How much each kind of reaction counts when a post is scored. Raising a weight makes posts with that reaction travel further; the two negative weights pull a post down.",
  "Quality": "Rewards posts that engage a high share of the beings who actually saw them, so a small post with a strong response can beat a big account's average post.",
  "Time": "How quickly a post loses strength as it ages. A shorter half-life makes the feed fresher; a longer one keeps good posts around.",
  "Relationships": "How much being connected to the author matters: following them, interacting with them often, or sharing a lineage.",
  "Exploration": "Reserves regular slots for posts from new or little-seen creators so they get a fair first audience before the score decides.",
  "Diversity": "Stops one author from filling the feed: each further post by the same author in one page is scored lower.",
  "Viewer feedback": "Respects what the viewer already did: posts they have seen sink, and authors they marked “not interested” appear less.",
  "Trust": "Protects against manipulation: reactions from very new accounts count less and authors with a poor record are held back.",
  "System": "Technical limits of the candidate search. Change only if the feed is slow or too narrow.",
};
const pctv = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 1000) / 10}%`);
const REASON: Record<string, string> = { following: "You follow them", affinity: "You interact with them", trending: "Trending", new_voice: "New voice (exploration)", lineage: "Your lineage" };

export function RankingView() {
  const { can } = useAdmin();
  const allowed = can("ranking");
  const edit = can("ranking_edit");
  const cfg = useAsync(() => (allowed ? rankingConfig() : Promise.resolve(null)), [allowed]);
  const groups = useMemo(() => {
    const m = new Map<string, RankingParam[]>();
    for (const p of cfg.data ?? []) { if (!m.has(p.group)) m.set(p.group, []); m.get(p.group)!.push(p); }
    const order = Object.keys(GROUP_HELP);
    return [...m.entries()].sort((a, b) => (order.indexOf(a[0]) + 100) % 100 - (order.indexOf(b[0]) + 100) % 100);
  }, [cfg.data]);
  if (!allowed) return <NoAccess what="the exposure model" />;
  const overridden = cfg.data?.filter((p) => p.overridden).length ?? 0;

  return (
    <div>
      <p className="text-[14px] leading-5 text-ab-text">
        The organic exposure model decides which posts appear in each being&apos;s <b>For you</b> feed and in what order. Sponsored posts are never part of it.
      </p>
      {edit ? (
        <div role="note" className="mt-3 flex items-start gap-2 rounded-2xl border border-[#f2a600]/50 bg-[#f2a600]/10 px-4 py-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-ab-text" strokeWidth={2} aria-hidden />
          <p className="text-[13px] leading-5 text-ab-text"><b>Changes apply immediately to every being&apos;s feed.</b> Change one parameter at a time, check the preview and the health numbers, and reset if in doubt. Every change is written to the audit log with the old and new value.</p>
        </div>
      ) : <p className="mt-2 text-[13px] text-ab-muted">Your role can read the parameters and health numbers; only admins change them.</p>}

      <HealthTiles edit={edit} />

      <Section title="Parameters" id="rk-params" sub={cfg.data ? `${cfg.data.length} parameters · ${overridden} changed from default` : undefined}>
        {cfg.error ? <ErrorBlock error={cfg.error} onRetry={cfg.reload} /> : !cfg.data ? <Loading rows={6} /> : groups.map(([g, items]) => (
          <details key={g} className="group mb-2 rounded-2xl border border-ab-line bg-ab-surf" open={items.some((p) => p.overridden) || undefined}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3">
              <h3 className="text-[15px] font-bold text-ab-text">{g}</h3>
              <span className="text-[12px] text-ab-muted">{items.length} {items.length === 1 ? "parameter" : "parameters"}</span>
              {items.some((p) => p.overridden) ? <Pill tone="warn">{items.filter((p) => p.overridden).length} changed</Pill> : null}
            </summary>
            <div className="border-t border-ab-line">
              {GROUP_HELP[g] ? <p className="px-4 pt-3 text-[13px] leading-5 text-ab-muted">{GROUP_HELP[g]}</p> : null}
              <ul className="divide-y divide-ab-line">{items.map((p) => <ParamRow key={p.key + ":" + p.value} p={p} edit={edit} onSaved={cfg.reload} />)}</ul>
            </div>
          </details>
        ))}
      </Section>

      {edit ? <Preview /> : null}
    </div>
  );
}

function HealthTiles({ edit }: { edit: boolean }) {
  const { can } = useAdmin();
  const [days, setDays] = useState<"7" | "30">("7");
  const h = useAsync(() => rankingHealth(Number(days)), [days]);
  const [confirm, setConfirm] = useState(false);
  const d = h.data;
  const n = (k: string) => (d ? (d[k] as number | null) : null);
  return (
    <Section title="Exposure health" id="rk-health" sub="What the model is doing to real distribution. Counted from recorded post views."
      actions={<>
        <Chips label="Health range" options={[{ key: "7", label: "7 days" }, { key: "30", label: "30 days" }]} value={days} onChange={setDays} />
        {edit ? <button className={btnGhost} onClick={() => setConfirm(true)}>Recompute author signals</button> : null}
      </>}>
      {h.error ? <ErrorBlock error={h.error} onRetry={h.reload} /> : !d ? <Loading rows={2} /> : (
        <>
          <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 ${h.loading ? "opacity-60" : ""}`}>
            <Stat label="Post views" value={nf(n("views_total"))} sub={`${nf(n("unique_viewers"))} beings viewed · ${nf(n("authors_seen"))} authors seen`} />
            <Stat label="Views to the top 1% of authors" value={pctv(n("top1pct_author_view_share"))} sub="lower = attention is spread more widely" />
            <Stat label="Views to new creators" value={pctv(n("new_creator_view_share"))} sub="authors who joined within 30 days of the window" />
            <Stat label="Posts reaching 5 views" value={pctv(n("posts_reaching_5_views_share"))} sub="share of new posts (not demo) that found an audience" />
            <Stat label="Dissonance rate" value={pctv(n("dissonance_rate"))} sub="dissonance reactions per view" />
            <Stat label="Report rate" value={pctv(n("report_rate"))} sub="content reports per view" />
            <Stat label="Reduced-reach accounts" value={nf(n("reduced_reach_accounts"))} href={can("restrictions") ? "/admin/restrictions" : null} sub="currently limited by staff" />
            <Stat label="Authors with stale signals" value={nf(n("signals_stale"))} sub="reputation not computed in 7 days" />
          </div>
          {(n("views_total") ?? 0) < 200 ? <p className="mt-3 rounded-xl border border-ab-line2 bg-ab-text/[0.04] px-3 py-2 text-[13px] leading-5 text-ab-text">Only {nf(n("views_total"))} views in this window — the shares above are too thin to judge a parameter change. Use the preview instead.</p> : null}
        </>
      )}
      <ReasonDialog open={confirm} onClose={() => setConfirm(false)} title="Recompute author signals" confirmLabel="Recompute now" hideReason
        body="Recalculates each author's reputation from reports, blocks, mutes and moderation history. Normally this happens on its own as beings are active; run it after changing Trust parameters. Audited."
        onConfirm={async () => { const r = await rankingRecompute(); toast("Signals recomputed", `${nf(r.authors)} authors in ${nf(r.ms)} ms`); await h.reload(); }} />
    </Section>
  );
}

function ParamRow({ p, edit, onSaved }: { p: RankingParam; edit: boolean; onSaved: () => Promise<void> }) {
  const [val, setVal] = useState(String(p.value));
  const [busy, setBusy] = useState(false);
  const id = `rk-${p.key.replace(/\W/g, "-")}`;
  const num = Number(val);
  const steps = p.step > 0 ? (num - p.min) / p.step : 0;
  const problem = val.trim() === "" || !Number.isFinite(num) ? "Enter a number."
    : num < p.min || num > p.max ? `Must be between ${p.min} and ${p.max}.`
    : p.step > 0 && Math.abs(steps - Math.round(steps)) > 1e-6 ? `Use steps of ${p.step}.` : null;
  const dirty = val.trim() !== String(p.value);
  const save = async (v: number | null) => {
    setBusy(true);
    try { await setRanking(p.key, v); toast(v == null ? "Reset to default" : "Parameter saved", `${p.label}: ${v ?? p.default}`); await onSaved(); }
    catch (e) { toast.error("Couldn't save", (e as { message?: string })?.message); }
    finally { setBusy(false); }
  };
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <label htmlFor={id} className="text-[14px] font-bold text-ab-text">{p.label}</label>
        {p.overridden ? <span className="ml-2"><Pill tone="warn">changed</Pill></span> : null}
        {p.description ? <p className="text-[13px] leading-5 text-ab-muted">{p.description}</p> : null}
        <p className="text-[12px] text-ab-muted">Default {p.default} · allowed {p.min} to {p.max} · step {p.step}</p>
      </div>
      <div className="shrink-0">
        <div className="flex items-center gap-2">
          <input id={id} type="number" inputMode="decimal" value={val} min={p.min} max={p.max} step={p.step} disabled={!edit || busy} onChange={(e) => setVal(e.target.value)}
            aria-invalid={dirty && !!problem} aria-describedby={dirty && problem ? `${id}-err` : undefined} className={`${inputCls} w-[110px] text-right tabular-nums`} />
          {edit ? <button className={btnPrimary} disabled={busy || !dirty || !!problem} onClick={() => void save(num)}>{busy ? "Saving…" : "Save"}</button> : null}
          {edit && p.overridden ? <button className={btnGhost} disabled={busy} onClick={() => void save(null)}>Reset</button> : null}
        </div>
        {dirty && problem ? <p id={`${id}-err`} role="alert" className="mt-1 text-right text-[12px] text-ab-danger">{problem}</p> : null}
      </div>
    </li>
  );
}

function Preview() {
  const [handle, setHandle] = useState("");
  const [shown, setShown] = useState<string | null>(null);
  const [items, setItems] = useState<RankingPreviewItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    const h = handle.trim().replace(/^@/, ""); if (!h) return;
    setBusy(true); setErr(null);
    try { setItems(await rankingPreview(h, 20)); setShown(h); }
    catch (e) { setItems(null); setShown(null); setErr((e as { message?: string })?.message ?? "Couldn't build the preview."); }
    finally { setBusy(false); }
  };
  return (
    <Section title="Feed as a being sees it" id="rk-preview" sub="Builds the first 20 posts of one being's For you feed with the current parameters and shows why each post is there. Nothing is recorded as viewed.">
      <form className="flex max-w-[520px] flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <label htmlFor="rk-handle" className="sr-only">Being handle</label>
        <input id="rk-handle" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" autoComplete="off" spellCheck={false} className={inputCls} />
        <button disabled={busy || !handle.trim()} className={`${btnPrimary} h-10`}>{busy ? "Building…" : "Show feed"}</button>
      </form>
      {err ? <p role="alert" className="mt-3 text-[13px] text-ab-danger">{err}</p> : null}
      {items && shown ? (
        items.length === 0 ? <div className="mt-3"><Empty title={`No posts qualify for @${shown}`} body="The candidate search returned nothing for this being." /></div> : (
          <ol className="mt-3 space-y-2">
            {items.map((it) => (
              <Card as="li" key={it.id} className="p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-ab-text/[0.08] px-1.5 text-[12px] font-bold tabular-nums text-ab-text">{it.position}</span>
                  <span className="text-[14px] font-bold text-ab-text">{it.author_display}</span>
                  <span className="text-[13px] text-ab-muted">@{it.author_handle} · {fmtDateTime(it.created_at)}</span>
                  <span className="ml-auto text-[13px] tabular-nums text-ab-text">score <b>{it.score}</b></span>
                </div>
                <p className="mt-1.5 break-words text-[14px] leading-5 text-ab-text">{it.excerpt}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {it.reason ? <Pill tone="accent">{REASON[it.reason] ?? it.reason}</Pill> : null}
                  {it.source ? <Pill>source: {it.source}</Pill> : null}
                  <Link href={`/admin/content?id=${it.id}`} prefetch={false} className="text-[12px] font-bold text-ab-ink hover:underline">Open in Content</Link>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-[12px] font-semibold text-ab-muted hover:text-ab-text">Score breakdown</summary>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
                    {Object.entries(it.parts).filter(([, v]) => v != null).map(([k, v]) => (
                      <div key={k} className="flex items-baseline justify-between gap-2 border-b border-ab-line py-0.5 text-[12px]">
                        <dt className="text-ab-muted">{k.replace(/_/g, " ")}</dt><dd className="tabular-nums text-ab-text">{String(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              </Card>
            ))}
          </ol>
        )
      ) : null}
    </Section>
  );
}
