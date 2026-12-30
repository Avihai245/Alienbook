"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { addNote, assignReport, decideAppeal, dismissReport, getReport, listAppeals, listReports, resolveReport } from "./api";
import {
  ActionList, Card, Chips, Drawer, Empty, ErrorBlock, Field, Loading, NoAccess, NotesPanel, Pill, ReasonDialog, Section, StateBadge, Who,
  ago, btnGhost, btnPrimary, fmtDateTime, inputCls, nf, selectCls, useAsync,
} from "./ui";
import type { AppealList, Report, ReportList, ReportTarget, Resolution } from "./types";

const STATUSES = [
  { key: "active", label: "Active" }, { key: "open", label: "Open" }, { key: "reviewing", label: "In review" },
  { key: "resolved", label: "Resolved" }, { key: "dismissed", label: "Dismissed" }, { key: "all", label: "All" },
] as const;
type StatusKey = (typeof STATUSES)[number]["key"];
const RESOLUTIONS: { key: Resolution; label: string; help: string }[] = [
  { key: "no_action", label: "No action", help: "The report was reviewed; nothing breaks the rules." },
  { key: "content_hidden", label: "Hide content", help: "Hides the reported transmission for everyone but its author." },
  { key: "content_removed", label: "Remove content", help: "Removes the reported transmission; the author can appeal." },
  { key: "user_suspended", label: "Suspend account", help: "Suspends the account behind the report for N days." },
  { key: "user_banned", label: "Ban account", help: "Bans the account behind the report (admins only)." },
];
const prio = (p: number) => <Pill tone={p <= 1 ? "danger" : p === 2 ? "warn" : "muted"}>P{Math.min(p, 3)}</Pill>;

export function ReportsView() {
  const { can } = useAdmin();
  const sp = useSearchParams(); const router = useRouter(); const pathname = usePathname();
  const tab = sp.get("tab") === "appeals" ? "appeals" : "reports";
  const setParam = (k: string, v: string | null) => { const u = new URLSearchParams(sp.toString()); if (v) u.set(k, v); else u.delete(k); router.replace(`${pathname}${u.toString() ? "?" + u : ""}`, { scroll: false }); };
  if (!can("reports")) return <NoAccess what="the reports queue" />;
  return (
    <div>
      <div role="tablist" aria-label="Queues" className="mb-4 flex border-b border-ab-line">
        {(["reports", "appeals"] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setParam("tab", t === "appeals" ? "appeals" : null)}
            className={`relative flex h-[46px] items-center px-4 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${tab === t ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
            {t === "reports" ? "Reports" : "Appeals"}{tab === t ? <span className="absolute inset-x-4 bottom-0 h-1 rounded-full bg-ab-accent" /> : null}
          </button>
        ))}
      </div>
      {tab === "reports" ? <ReportsQueue openId={sp.get("id")} setOpen={(id) => setParam("id", id)} /> : <AppealsQueue />}
    </div>
  );
}

function ReportsQueue({ openId, setOpen }: { openId: string | null; setOpen: (id: string | null) => void }) {
  const [status, setStatus] = useState<StatusKey>("active");
  const [priority, setPriority] = useState<string>("");
  const [type, setType] = useState<string>("");
  const [assigned, setAssigned] = useState<string>("");
  const [data, setData] = useState<ReportList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  const opts = { status, priority: priority ? Number(priority) : null, targetType: type || null, assigned: assigned || null };
  const key = JSON.stringify(opts);
  useEffect(() => {
    let on = true; setError(null); setData(null);
    listReports(JSON.parse(key)).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [key, nonce]);
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listReports({ ...opts, offset: data.next.offset }); setData({ ...r, items: [...data.items, ...r.items] }); } catch (e) { setError(e); } finally { setMore(false); }
  };
  const c = data?.counts;
  return (
    <div>
      <Chips label="Report status" options={[...STATUSES]} value={status} onChange={setStatus}
        counts={c ? { active: c.active, open: c.open, reviewing: c.reviewing, resolved: c.resolved, dismissed: c.dismissed } : undefined} />
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value)} className={`${selectCls} w-full`}><option value="">Any priority</option><option value="1">P1 — safety</option><option value="2">P2 — abuse</option><option value="3">P3 — other</option></select></Field>
        <Field label="Target"><select value={type} onChange={(e) => setType(e.target.value)} className={`${selectCls} w-full`}><option value="">Any target</option>
          {["transmission", "profile", "community", "message", "channel"].map((t) => <option key={t} value={t}>{t}{c?.by_type?.[t] ? ` (${c.by_type[t]} active)` : ""}</option>)}</select></Field>
        <Field label="Assigned"><select value={assigned} onChange={(e) => setAssigned(e.target.value)} className={`${selectCls} w-full`}><option value="">Anyone</option><option value="me">Assigned to me{c ? ` (${c.mine})` : ""}</option><option value="unassigned">Unassigned</option></select></Field>
      </div>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={5} /> : data.items.length === 0 ? (
          <Empty title={status === "active" ? "The queue is clear" : "No reports here"} body={status === "active" ? "No open reports match these filters." : "Try another status or filter."} />
        ) : (
          <>
            <ul className="space-y-2">{data.items.map((r) => <ReportCard key={r.id} r={r} onOpen={() => setOpen(r.id)} />)}</ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
          </>
        )}
      </div>
      {openId ? <ReportDrawer id={openId} onClose={() => setOpen(null)} onChanged={() => setNonce((n) => n + 1)} /> : null}
    </div>
  );
}

function TargetSummary({ t, compact }: { t: ReportTarget; compact?: boolean }) {
  if ("missing" in t && t.missing) return <p className="text-[13px] text-ab-muted">The reported {t.kind} no longer exists.</p>;
  switch (t.kind) {
    case "transmission": {
      const x = t as Extract<ReportTarget, { kind: "transmission" }>;
      return (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><Who p={x.author} link={!compact} size={24} /><StateBadge state={x.moderation_state} deleted={x.deleted} />{x.media_count ? <Pill>{x.media_count} media</Pill> : null}</div>
          <p className={`mt-1 whitespace-pre-wrap break-words text-[14px] leading-5 text-ab-text ${compact ? "line-clamp-2" : ""}`}>{x.excerpt || <span className="text-ab-muted">(no text)</span>}</p>
        </div>
      );
    }
    case "profile": return <Who p={t as Extract<ReportTarget, { kind: "profile" }>} link={!compact} />;
    case "community": {
      const x = t as Extract<ReportTarget, { kind: "community" }>;
      return <p className="text-[14px] text-ab-text"><b>{x.name}</b> <span className="text-ab-muted">c/{x.slug} · {x.visibility} · {x.status} · owner @{x.owner?.handle ?? "—"}</span></p>;
    }
    case "message": {
      const x = t as Extract<ReportTarget, { kind: "message" }>;
      return <p className="flex flex-wrap items-center gap-2 text-[13px] text-ab-muted"><Lock className="h-3.5 w-3.5" />Direct message from @{x.sender?.handle ?? "deleted"} · {fmtDateTime(x.created_at)} — end-to-end encrypted, content is not available to staff.</p>;
    }
    case "channel": return <p className="text-[14px] text-ab-text">Channel: {(t as Extract<ReportTarget, { kind: "channel" }>).title}</p>;
    case "broadcast": {
      const x = t as Extract<ReportTarget, { kind: "broadcast" }>;
      return <p className="text-[14px] text-ab-text">Chat channel <b>{x.name}</b> <span className="text-ab-muted">/{x.slug} · owner @{x.owner?.handle ?? "—"}{x.about ? ` · ${x.about}` : ""}</span></p>;
    }
    default: return null;
  }
}

function ReportCard({ r, onOpen }: { r: Report; onOpen: () => void }) {
  return (
    <Card as="li" className="relative p-4 transition-colors hover:bg-ab-text/[0.03]">
      <div className="flex flex-wrap items-center gap-2">
        {prio(r.priority)}<span className="text-[15px] font-bold text-ab-text">{r.reason.replace(/_/g, " ")}</span>
        <Pill>{r.target_type}</Pill>
        <Pill tone={r.status === "open" ? "danger" : r.status === "reviewing" ? "warn" : "muted"}>{r.status === "reviewing" ? "in review" : r.status}</Pill>
        {r.target_active_reports > 1 ? <Pill tone="danger">{r.target_active_reports} active reports on this target</Pill> : null}
        <span className="ml-auto text-[12px] text-ab-muted">{ago(r.created_at)}</span>
      </div>
      <div className="mt-2"><TargetSummary t={r.target} compact /></div>
      {r.details ? <p className="mt-2 line-clamp-2 break-words text-[13px] text-ab-muted">“{r.details}”</p> : null}
      <p className="mt-2 text-[12px] text-ab-muted">Reported by @{r.reporter?.handle ?? "deleted"}{r.assigned ? ` · assigned to @${r.assigned.handle}` : ""}{r.resolution ? ` · ${r.resolution.replace(/_/g, " ")} by @${r.resolved_by ?? "—"}` : ""}</p>
      <button onClick={onOpen} className="absolute inset-0 rounded-2xl" aria-label={`Open report: ${r.reason} on ${r.target_type}`} />
    </Card>
  );
}

function ReportDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { can, session } = useAdmin();
  const { data, error, reload } = useAsync(() => getReport(id), [id]);
  const [dlg, setDlg] = useState<null | "resolve" | "dismiss">(null);
  const [resolution, setResolution] = useState<Resolution>("no_action");
  const [apply, setApply] = useState(true);
  const [days, setDays] = useState(7);
  const [all, setAll] = useState(true);
  const r = data?.report;
  const active = r && (r.status === "open" || r.status === "reviewing");
  const after = async (msg: string) => { toast(msg); onChanged(); await reload(); };
  const resOptions = RESOLUTIONS.filter((x) => (x.key !== "user_banned" || can("ban")) && (!x.key.startsWith("content") || r?.target.kind === "transmission"));
  return (
    <Drawer open onClose={onClose} title="Report">
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data || !r ? <Loading rows={4} /> : (
        <div>
          <div className="flex flex-wrap items-center gap-2">{prio(r.priority)}<span className="text-[18px] font-bold text-ab-text">{r.reason.replace(/_/g, " ")}</span><Pill>{r.target_type}</Pill><Pill>{r.status === "reviewing" ? "in review" : r.status}</Pill></div>
          <p className="mt-1 text-[13px] text-ab-muted">Filed {fmtDateTime(r.created_at)} by @{r.reporter?.handle ?? "deleted"} · {nf(r.target_total_reports)} report{r.target_total_reports === 1 ? "" : "s"} on this target in total</p>
          {r.details ? <p className="mt-3 whitespace-pre-wrap break-words rounded-xl border border-ab-line px-3 py-2 text-[14px] text-ab-text">{r.details}</p> : null}

          <Section title="Reported">
            <Card className="p-3"><TargetSummary t={r.target} /></Card>
            <div className="mt-2 flex flex-wrap gap-2">
              {r.target.kind === "transmission" && !("missing" in r.target) ? <Link className={btnGhost} href={`/admin/content?id=${r.target_id}`}>Open in content review</Link> : null}
              {r.target.kind === "profile" && !("missing" in r.target) ? <Link className={btnGhost} href={`/admin/users/${r.target_id}`}>Open user</Link> : null}
              {r.target.kind === "community" && !("missing" in r.target) ? <Link className={btnGhost} href={`/admin/communities?id=${r.target_id}`}>Open community</Link> : null}
            </div>
          </Section>

          {r.resolution ? (
            <Section title="Outcome"><p className="text-[14px] text-ab-text">{r.resolution.replace(/_/g, " ")} by @{r.resolved_by ?? "—"} · {fmtDateTime(r.resolved_at)}</p>{r.resolution_note ? <p className="mt-1 text-[13px] text-ab-muted">{r.resolution_note}</p> : null}</Section>
          ) : null}

          {active && can("moderate") ? (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-ab-line pt-4">
              {r.assigned?.id !== session.user_id ? <button className={btnGhost} onClick={async () => { try { await assignReport(r.id); await after("Assigned to you"); } catch (e) { toast.error("Couldn't assign", (e as Error).message); } }}>Assign to me</button> : <Pill tone="accent">Assigned to you</Pill>}
              <button className={btnPrimary} onClick={() => { setResolution(r.target.kind === "transmission" ? "content_removed" : "no_action"); setDlg("resolve"); }}>Resolve…</button>
              <button className={btnGhost} onClick={() => setDlg("dismiss")}>Dismiss</button>
            </div>
          ) : null}

          <Section title={`Other reports on this target (${data.related.length})`}>
            {data.related.length === 0 ? <p className="text-[13px] text-ab-muted">None.</p> : (
              <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">{data.related.map((x) => (
                <li key={x.id} className="px-3 py-2 text-[13px]"><div className="flex flex-wrap gap-2"><Pill>{x.status}</Pill><b className="text-ab-text">{x.reason}</b><span className="text-ab-muted">@{x.reporter?.handle ?? "deleted"} · {fmtDateTime(x.created_at)}</span></div>{x.details ? <p className="mt-1 break-words text-ab-text">{x.details}</p> : null}</li>
              ))}</ul>
            )}
          </Section>
          <Section title="Moderation history on this target"><ActionList items={data.moderation} /></Section>
          <Section title="Staff notes"><NotesPanel notes={data.notes} canAdd={can("notes")} onAdd={async (b) => { await addNote("report", r.id, b); await reload(); }} /></Section>

          <ReasonDialog open={dlg === "resolve"} onClose={() => setDlg(null)} title="Resolve report" confirmLabel="Resolve" danger={resolution === "user_banned" || resolution === "content_removed"}
            reasonLabel="Note (kept with the report and in the audit log)"
            body="Reporters get a notification that their report was reviewed. The action and the resolution are applied together."
            onConfirm={async (note) => {
              const res = await resolveReport(r.id, resolution, note || null, apply, resolution === "user_suspended" ? days : null, all);
              await after(`Resolved ${res.reports_closed} report${res.reports_closed === 1 ? "" : "s"}`);
            }}>
            <fieldset>
              <legend className="mb-1 text-[13px] font-semibold text-ab-muted">Resolution</legend>
              <div className="space-y-1.5">{resOptions.map((o) => (
                <label key={o.key} className="flex cursor-pointer items-start gap-2 rounded-lg border border-ab-line px-3 py-2">
                  <input type="radio" name="resolution" checked={resolution === o.key} onChange={() => setResolution(o.key)} className="mt-1 accent-[var(--ab-accent)]" />
                  <span><span className="block text-[14px] font-bold text-ab-text">{o.label}</span><span className="block text-[12px] text-ab-muted">{o.help}</span></span>
                </label>
              ))}</div>
            </fieldset>
            {resolution === "user_suspended" ? <Field label="Suspension days (1–365)"><input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))} className={inputCls} /></Field> : null}
            {resolution !== "no_action" ? <label className="flex items-center gap-2 text-[14px] text-ab-text"><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} className="accent-[var(--ab-accent)]" />Apply the action now (otherwise only record the resolution)</label> : null}
            <label className="flex items-center gap-2 text-[14px] text-ab-text"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} className="accent-[var(--ab-accent)]" />Also close the other active reports on this target</label>
          </ReasonDialog>
          <ReasonDialog open={dlg === "dismiss"} onClose={() => setDlg(null)} title="Dismiss report" confirmLabel="Dismiss" reasonLabel="Note (kept with the report)"
            body="Dismissing closes this report without action. The reporter is told it was reviewed. Content hidden automatically by the report threshold stays hidden until you restore it."
            onConfirm={async (note) => { await dismissReport(r.id, note || null, false); await after("Report dismissed"); }} />
        </div>
      )}
    </Drawer>
  );
}

function AppealsQueue() {
  const { can } = useAdmin();
  const [status, setStatus] = useState<"open" | "upheld" | "overturned" | "all">("open");
  const [nonce, setNonce] = useState(0);
  const { data, error, reload } = useAsync<AppealList>(() => listAppeals(status), [status, nonce]);
  const [dlg, setDlg] = useState<null | { id: string; decision: "upheld" | "overturned"; kind: string }>(null);
  return (
    <div>
      <Chips label="Appeal status" value={status} onChange={setStatus} counts={data?.counts}
        options={[{ key: "open", label: "Open" }, { key: "upheld", label: "Upheld" }, { key: "overturned", label: "Overturned" }, { key: "all", label: "All" }]} />
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={4} /> : data.items.length === 0 ? <Empty title={status === "open" ? "No open appeals" : "No appeals here"} /> : (
          <ul className="space-y-2">{data.items.map((a) => (
            <Card as="li" key={a.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2"><Who p={a.user} size={28} /><Pill>{a.target_type}</Pill><Pill tone={a.status === "open" ? "warn" : "muted"}>{a.status}</Pill><span className="ml-auto text-[12px] text-ab-muted">{ago(a.created_at)}</span></div>
              {a.action ? <p className="mt-2 text-[13px] text-ab-muted">Appealing: <b className="text-ab-text">{a.action.action.replace(/_/g, " ")}</b> by @{a.action.actor ?? "system"} · {fmtDateTime(a.action.created_at)}{a.action.reason ? ` — ${a.action.reason}` : ""}</p> : null}
              {a.reach ? <p className="mt-2 text-[13px] text-ab-muted">In force: <b className="text-ab-text">reduced reach ×{a.reach.multiplier}</b> by @{a.reach.set_by ?? "system"}{a.reach.expires_at ? ` until ${fmtDateTime(a.reach.expires_at)}` : ", until lifted"}{a.reach.reason ? ` — ${a.reach.reason}` : ""}</p> : null}
              <div className="mt-2"><TargetSummary t={a.target} compact /></div>
              <p className="mt-2 whitespace-pre-wrap break-words rounded-xl border border-ab-line px-3 py-2 text-[14px] text-ab-text">{a.message}</p>
              {a.decision_note || a.decided_at ? <p className="mt-2 text-[12px] text-ab-muted">Decided by @{a.decided_by ?? "—"} · {fmtDateTime(a.decided_at)}{a.decision_note ? ` — ${a.decision_note}` : ""}</p> : null}
              {a.status === "open" && can("moderate") ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className={btnPrimary} onClick={() => setDlg({ id: a.id, decision: "overturned", kind: a.target_type })}>Overturn</button>
                  <button className={btnGhost} onClick={() => setDlg({ id: a.id, decision: "upheld", kind: a.target_type })}>Uphold</button>
                </div>
              ) : null}
            </Card>
          ))}</ul>
        )}
      </div>
      {dlg ? (
        <ReasonDialog open onClose={() => setDlg(null)} title={dlg.decision === "overturned" ? "Overturn the decision" : "Uphold the decision"} confirmLabel={dlg.decision === "overturned" ? "Overturn" : "Uphold"}
          danger={false} reasonLabel="Note to the being (also kept in the audit log)"
          body={dlg.decision === "overturned" ? (dlg.kind === "transmission" ? "Restores the transmission and tells the author." : "Restores the account and lifts any reduced reach (lifting a ban needs an admin), and tells the being.") : "Keeps the decision in place and tells the being."}
          onConfirm={async (note) => { await decideAppeal(dlg.id, dlg.decision, note || null); toast(dlg.decision === "overturned" ? "Appeal overturned" : "Appeal upheld"); setNonce((n) => n + 1); }} />
      ) : null}
    </div>
  );
}

