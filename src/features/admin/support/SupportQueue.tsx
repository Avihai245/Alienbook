"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { categoryLabel, CATEGORIES } from "@/features/support/shared";
import type { TicketStatus } from "@/features/support/types";
import { useAdmin } from "../AdminShell";
import type { AdminError } from "../api";
import { Card, Chips, Empty, ErrorBlock, Field, Loading, NoAccess, Pill, Section, Stat, ago, btnGhost, inputCls, nf, selectCls } from "../ui";
import { listAgents, listTickets, supportStats, type QueueFilter } from "./api";
import type { StaffTicketList, StaffTicketRow, SupportAgent, SupportStats } from "./types";

const STATUSES = [
  { key: "active", label: "Active" }, { key: "open", label: "Waiting on us" }, { key: "pending", label: "Waiting on requester" },
  { key: "resolved", label: "Resolved" }, { key: "closed", label: "Closed" }, { key: "all", label: "All" },
] as const;
type StatusKey = (typeof STATUSES)[number]["key"];
export const PRIORITY: Record<number, { label: string; tone: "danger" | "warn" | "muted" }> = {
  1: { label: "P1 urgent", tone: "danger" }, 2: { label: "P2 high", tone: "warn" }, 3: { label: "P3 normal", tone: "muted" }, 4: { label: "P4 low", tone: "muted" },
};
export const STAFF_STATUS: Record<TicketStatus, { label: string; tone: "danger" | "warn" | "accent" | "muted" }> = {
  open: { label: "Waiting on us", tone: "danger" }, pending: { label: "Waiting on requester", tone: "warn" },
  resolved: { label: "Resolved", tone: "accent" }, closed: { label: "Closed", tone: "muted" },
};

function duration(minutes: number | null | undefined) {
  if (minutes == null) return "—";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 6) / 10} h`;
  return `${Math.round(minutes / 144) / 10} d`;
}

export function StatsStrip({ days = 30 }: { days?: number }) {
  const [s, setS] = useState<SupportStats | null>(null);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => { supportStats(days).then(setS).catch(setErr); }, [days]);
  if (err) return (err as AdminError).denied ? null : <ErrorBlock error={err} />;
  if (!s) return <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="ab-skeleton h-[92px] rounded-2xl" />)}</div>;
  const backlog = CATEGORIES.map((c) => [c, s.backlog_by_category[c.key] ?? 0] as const).filter(([, n]) => n > 0);
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <Stat label="Waiting on us" value={nf(s.open)} sub={`${nf(s.pending)} waiting on requester`} />
        <Stat label="Unassigned" value={nf(s.unassigned)} />
        <Stat label={`Waiting over ${s.first_response_target_hours} h`} value={nf(s.overdue)} tone={s.overdue > 0 ? "danger" : undefined} sub={s.oldest_waiting_since ? `oldest ${ago(s.oldest_waiting_since)}` : "none waiting"} />
        <Stat label="Median first response" value={duration(s.first_response.median_minutes)} sub={s.first_response.n ? `${nf(s.first_response.n)} answered · ${s.window_days} d` : `no answers yet · ${s.window_days} d`} />
        <Stat label="Median resolution time" value={duration(s.resolution.median_hours == null ? null : s.resolution.median_hours * 60)} sub={`${nf(s.resolution.n)} resolved · ${s.window_days} d`} />
        <Stat label="Satisfaction" value={s.satisfaction.average == null ? "—" : `${s.satisfaction.average} / 5`} sub={s.satisfaction.n ? `${nf(s.satisfaction.n)} rating${s.satisfaction.n === 1 ? "" : "s"} · ${s.window_days} d` : `no ratings yet · ${s.window_days} d`} />
      </div>
      {backlog.length ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ab-muted">
          <span className="font-semibold">Active backlog by topic:</span>
          {backlog.map(([c, n]) => <Pill key={c.key}>{c.label} {nf(n)}</Pill>)}
        </p>
      ) : null}
    </div>
  );
}

export function SupportQueue() {
  const { session } = useAdmin();
  const [status, setStatus] = useState<StatusKey>("active");
  const [category, setCategory] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("");
  const [overdue, setOverdue] = useState(false);
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<StaffTicketList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const filter: QueueFilter = { status, category, assignee, priority, q, overdue };
  const key = JSON.stringify(filter);

  useEffect(() => {
    let on = true; setError(null); setData(null);
    listTickets(JSON.parse(key)).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [key, nonce]);
  useEffect(() => { listAgents().then(setAgents).catch(() => setAgents([])); }, []);

  // Keyboard: "/" focuses search, j / k move through the queue (Enter opens the focused request).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); return; }
      if (e.key !== "j" && e.key !== "k") return;
      const links = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>("a[data-ticket]") ?? []);
      if (!links.length) return;
      const i = links.indexOf(document.activeElement as HTMLAnchorElement);
      const n = e.key === "j" ? Math.min(i + 1, links.length - 1) : Math.max(i - 1, 0);
      links[i === -1 ? 0 : n]?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listTickets(filter, data.next.offset); setData({ ...r, items: [...data.items, ...r.items] }); } catch (e) { setError(e); } finally { setMore(false); }
  };
  const onSearch = (e: FormEvent) => { e.preventDefault(); setQ(qInput.trim()); };
  const denied = (error as AdminError | null)?.denied;
  const c = data?.counts;

  return (
    <div>
      <Section title="Support desk" id="support-stats-h" sub="Requests from beings and advertisers. Figures are computed from real requests; nothing is estimated.">
        <StatsStrip />
      </Section>
      <Section title="Queue" id="support-queue-h" sub="Sorted by priority, then by how long the requester has been waiting. Keys: / search · j k move · Enter open.">
        {denied ? <NoAccess what="the support queue (aggregate figures only)" /> : (
          <>
            <Chips label="Request status" options={[...STATUSES]} value={status} onChange={setStatus} counts={c ? { active: c.active, open: c.open, pending: c.pending } : undefined} />
            <form onSubmit={onSearch} role="search" className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="support-q">Search requests by subject, #number or @handle</label>
              <input id="support-q" ref={searchRef} value={qInput} onChange={(e) => setQInput(e.target.value)} maxLength={100} placeholder="Search subject, #number or @handle" className={inputCls} />
              <button className={`${btnGhost} disabled:opacity-50`} aria-label="Search" disabled={qInput.trim() === q} title={qInput.trim() === q ? "Type a subject, #number or @handle to search" : undefined}><Search className="h-4 w-4" aria-hidden /><span className="hidden sm:inline">Search</span></button>
            </form>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Topic"><select value={category} onChange={(e) => setCategory(e.target.value)} className={`${selectCls} w-full`}><option value="">Any topic</option>{CATEGORIES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>
              <Field label="Assigned to"><select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={`${selectCls} w-full`}>
                <option value="">Anyone</option><option value="me">Me{c ? ` (${c.mine})` : ""}</option><option value="unassigned">Unassigned{c ? ` (${c.unassigned})` : ""}</option>
                {agents.filter((a) => a.id !== session.user_id).map((a) => <option key={a.id} value={a.id}>@{a.handle}</option>)}</select></Field>
              <Field label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value)} className={`${selectCls} w-full`}><option value="">Any priority</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}</select></Field>
              <label className="flex min-h-10 items-center gap-2 self-end text-[14px] font-semibold text-ab-text">
                <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} className="h-5 w-5 accent-[var(--ab-accent)]" />
                Waiting over {data?.target_hours ?? 24} h{c ? ` (${c.overdue})` : ""}
              </label>
            </div>
            <div className="mt-4">
              {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={5} /> : data.items.length === 0 ? (
                <Empty title={status === "active" && !q && !category && !assignee && !priority && !overdue ? "The queue is clear" : "No requests match"} body={status === "active" ? "No active support requests match these filters." : "Try another status or filter."} />
              ) : (
                <>
                  <ul ref={listRef} className="space-y-2">{data.items.map((t) => <TicketCard key={t.id} t={t} />)}</ul>
                  {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
                </>
              )}
            </div>
          </>
        )}
      </Section>
    </div>
  );
}

function TicketCard({ t }: { t: StaffTicketRow }) {
  const st = STAFF_STATUS[t.status]; const pr = PRIORITY[t.priority];
  return (
    <Card as="li" className="relative p-4 transition-colors focus-within:border-ab-accent hover:bg-ab-text/[0.03]">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={pr.tone}>{pr.label}</Pill>
        <Pill tone={st.tone}>{st.label}</Pill>
        <Pill>{categoryLabel(t.category)}</Pill>
        {t.overdue ? <Pill tone="danger">Overdue</Pill> : null}
        {t.business_id ? <Pill>Advertiser</Pill> : null}
        <span className="ml-auto text-[12px] text-ab-muted">{t.status === "open" && t.waiting_since ? `waiting ${ago(t.waiting_since).replace(" ago", "")}` : ago(t.last_message_at)}</span>
      </div>
      <p className="mt-2 break-words text-[15px] font-bold text-ab-text">
        <Link href={`/admin/support/${t.id}`} data-ticket className="rounded after:absolute after:inset-0 after:rounded-2xl focus:outline-none">
          <span className="text-ab-muted">#{t.number}</span> {t.subject}
        </Link>
      </p>
      {t.preview ? <p className="mt-1 line-clamp-2 break-words text-[13px] leading-5 text-ab-muted">{t.preview.from === "staff" ? "Support: " : "Requester: "}{t.preview.text}</p> : null}
      <p className="mt-2 text-[12px] text-ab-muted">
        From @{t.requester?.handle ?? "deleted"} · {t.assignee ? `assigned to @${t.assignee.handle}` : "unassigned"}
        {t.satisfaction ? ` · rated ${t.satisfaction}/5` : ""}{t.reopened_count ? ` · reopened ${t.reopened_count}×` : ""}
      </p>
    </Card>
  );
}
