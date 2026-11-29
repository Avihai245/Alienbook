"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Spinner } from "@/components/ui/Spinner";
import { useAdmin } from "./AdminShell";
import { toast } from "@/components/ui/toast";
import { exportAudit, listAudit } from "./api";
import { Card, Empty, ErrorBlock, Field, Loading, NoAccess, Pill, RoleBadge, btnGhost, fmtDateTime, inputCls, selectCls } from "./ui";
import type { AuditList, AuditRow } from "./types";

function targetHref(r: AuditRow): string | null {
  if (!r.target_id) return null;
  if (r.target_type === "profile") return `/admin/users/${r.target_id}`;
  if (r.target_type === "transmission") return `/admin/content?id=${r.target_id}`;
  if (r.target_type === "report") return `/admin/reports?id=${r.target_id}`;
  if (r.target_type === "community") return `/admin/communities?id=${r.target_id}`;
  return null;
}

export function AuditView() {
  const { can } = useAdmin();
  const allowed = can("audit");
  const [action, setAction] = useState(""); const [actor, setActor] = useState(""); const [target, setTarget] = useState("");
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const [f, setF] = useState({ action: "", actor: "", target: "", from: "", to: "" });
  const [data, setData] = useState<AuditList | null>(null);
  const [actions, setActions] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => { const t = setTimeout(() => setF({ action, actor: actor.trim(), target: target.trim(), from, to }), 300); return () => clearTimeout(t); }, [action, actor, target, from, to]);
  const opts = (beforeId?: number | null) => ({
    action: f.action, actor: f.actor, targetId: f.target, beforeId: beforeId ?? null,
    from: f.from ? new Date(f.from + "T00:00:00Z").toISOString() : null,
    to: f.to ? new Date(new Date(f.to + "T00:00:00Z").getTime() + 86400000).toISOString() : null,
  });
  const key = JSON.stringify(f);
  useEffect(() => {
    if (!allowed) return;
    let on = true; setError(null); setData(null);
    listAudit(opts()).then((r) => { if (!on) return; setData(r); setActions(r.actions); }).catch((e) => on && setError(e));
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, allowed, nonce]);
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      const o = opts();
      const r = await exportAudit({ action: o.action, actor: o.actor, targetId: o.targetId, from: o.from, to: o.to });
      // Quote everything and neutralise cells a spreadsheet would run as a formula.
      const cell = (v: unknown) => { let t = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
      const head = ["id", "created_at", "action", "result", "actor", "actor_roles", "target_type", "target_id", "details"];
      const csv = [head.join(","), ...r.rows.map((x) => [x.id, x.created_at, x.action, x.result, x.actor, x.actor_roles, x.target_type, x.target_id, x.details].map(cell).join(","))].join("\r\n");
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = `alienbook-audit-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("Audit export ready", `${r.count} rows${r.truncated ? " (newest 5,000 — narrow the filters for the rest)" : ""}. The export itself was logged.`);
      setNonce((n) => n + 1);
    } catch (e) { toast.error("Couldn't export", (e as { message?: string })?.message); }
    finally { setExporting(false); }
  };
  if (!allowed) return <NoAccess what="the audit log" />;
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listAudit(opts(data.next.before_id)); setData({ ...r, items: [...data.items, ...r.items] }); } catch (e) { setError(e); } finally { setMore(false); }
  };
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="min-w-0 flex-1 text-[13px] text-ab-muted">Append-only record of every staff mutation and sensitive read. Rows cannot be edited or deleted — not even by the database owner.</p>
        {can("audit_export") ? <button onClick={() => void exportCsv()} disabled={exporting} className={btnGhost}>{exporting ? "Exporting…" : "Export CSV"}</button> : null}
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Action"><select value={action} onChange={(e) => setAction(e.target.value)} className={`${selectCls} w-full`}><option value="">All actions</option>{actions.map((a) => <option key={a} value={a}>{a}</option>)}</select></Field>
        <Field label="Actor"><input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="@handle" className={inputCls} /></Field>
        <Field label="Target id"><input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="uuid or key" className={inputCls} /></Field>
        <Field label="From (UTC)"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} /></Field>
        <Field label="To (UTC)"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} /></Field>
      </div>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={6} /> : data.actor_missing ? <Empty title={`No being called ${f.actor}`} /> : data.items.length === 0 ? <Empty title="No audit entries match" /> : (
          <>
            <ul className="space-y-2">{data.items.map((r) => <AuditItem key={r.id} r={r} />)}</ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load older"}</button></div> : null}
          </>
        )}
      </div>
    </div>
  );
}

function AuditItem({ r }: { r: AuditRow }) {
  const href = targetHref(r);
  const { actor_handle: _h, aal, ...rest } = r.details as Record<string, unknown>;
  void _h;
  return (
    <Card as="li" className="p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={/delete|ban|role|factor/.test(r.action) ? "danger" : /view_email|search_email|export|reach|ranking/.test(r.action) ? "warn" : "muted"}>{r.action}</Pill>
        <span className="text-[14px] font-bold text-ab-text">@{r.actor.handle ?? "unknown"}</span>
        {"deleted" in r.actor && r.actor.deleted ? <Pill>account deleted</Pill> : null}
        {r.actor_roles.map((x) => <RoleBadge key={x} role={x} />)}
        {aal ? <Pill tone={aal === "aal2" ? "accent" : "muted"}>{String(aal)}</Pill> : null}
        {r.result !== "ok" ? <Pill tone="danger">{r.result}</Pill> : null}
        <span className="ml-auto text-[12px] text-ab-muted">#{r.id} · {fmtDateTime(r.created_at)}</span>
      </div>
      {r.target_type ? (
        <p className="mt-1 text-[13px] text-ab-muted">
          {r.target_type}{r.target_id ? <> · {href ? <Link href={href} className="font-mono text-ab-ink hover:underline">{r.target_id}</Link> : <span className="font-mono">{r.target_id}</span>}</> : null}
        </p>
      ) : null}
      {Object.keys(rest).length ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-[12px] font-semibold text-ab-muted hover:text-ab-text">Details</summary>
          <pre className="mt-1 max-h-[240px] overflow-auto whitespace-pre-wrap break-all rounded-lg bg-ab-surf2 p-2 font-mono text-[12px] text-ab-text">{JSON.stringify(rest, null, 2)}</pre>
        </details>
      ) : null}
    </Card>
  );
}
