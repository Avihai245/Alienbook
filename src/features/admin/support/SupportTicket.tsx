"use client";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ArrowLeft, Lock, Star } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { CATEGORIES, categoryLabel } from "@/features/support/shared";
import type { TicketCategory, TicketStatus } from "@/features/support/types";
import { useAdmin } from "../AdminShell";
import { revealEmail, type AdminError } from "../api";
import { Card, Drawer, Empty, ErrorBlock, Field, KV, Loading, NoAccess, Pill, StateBadge, StatusBadge, Who, ago, btnDanger, btnGhost, btnPrimary, fmtDate, fmtDateTime, inputCls, nf, selectCls } from "../ui";
import { addInternalNote, assignTicket, deleteMacro, getStaffTicket, listAgents, listMacros, replyAsStaff, saveMacro, updateTicket } from "./api";
import { PRIORITY, STAFF_STATUS } from "./SupportQueue";
import type { Macro, RequesterCard, StaffMessage, StaffTicketDetail, SupportAgent } from "./types";

const STATUS_WORD: Record<string, string> = { open: "waiting on us", pending: "waiting on requester", resolved: "resolved", closed: "closed" };

function eventLine(m: StaffMessage): string {
  const who = m.author ? `@${m.author.handle}` : m.meta.by === "requester" ? "The requester" : "System";
  switch (m.meta.event) {
    case "assigned": return m.meta.to ? `${who} assigned this to @${m.meta.to}${m.meta.auto ? " (first reply)" : ""}` : `${who} unassigned this${m.meta.from ? ` from @${m.meta.from}` : ""}`;
    case "priority": return `${who} changed priority P${m.meta.from} → P${m.meta.to}`;
    case "category": return `${who} moved this from ${categoryLabel(String(m.meta.from))} to ${categoryLabel(String(m.meta.to))}`;
    case "status": return `${m.meta.by === "requester" ? "The requester" : who} changed status: ${STATUS_WORD[String(m.meta.from)] ?? m.meta.from} → ${STATUS_WORD[String(m.meta.to)] ?? m.meta.to}`;
    case "rated": return `The requester rated this ${m.meta.rating}/5`;
    case "rating_cleared": return `Rating ${m.meta.rating}/5 cleared because the request was reopened`;
    default: return "Updated";
  }
}

export function SupportTicket({ id }: { id: string }) {
  const { session } = useAdmin();
  const [data, setData] = useState<StaffTicketDetail | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [agents, setAgents] = useState<SupportAgent[]>([]);
  const [macros, setMacros] = useState<Macro[]>([]);
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [after, setAfter] = useState<"pending" | "resolved" | "open">("pending");
  const [busy, setBusy] = useState(false);
  const [macroDrawer, setMacroDrawer] = useState(false);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const ids = useId();

  const load = useCallback(async () => {
    try { setData(await getStaffTicket(id)); setError(null); } catch (e) { setError(e); }
  }, [id]);
  const loadMacros = useCallback(() => { listMacros().then(setMacros).catch(() => setMacros([])); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { listAgents().then(setAgents).catch(() => setAgents([])); loadMacros(); }, [loadMacros]);

  const act = useCallback(async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try { await fn(); if (done) toast(done); await load(); return true; }
    catch (e) { toast.error((e as AdminError).message ?? "That didn't work."); return false; }
    finally { setBusy(false); }
  }, [load]);

  const t = data?.ticket;
  const mine = t?.assignee?.id === session.user_id;
  // Keyboard: r reply · n internal note · a assign to me (outside of form fields).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      if (e.key === "r" || e.key === "n") { e.preventDefault(); setMode(e.key === "r" ? "reply" : "note"); requestAnimationFrame(() => boxRef.current?.focus()); }
      else if (e.key === "a" && t && !mine && !busy) { e.preventDefault(); void act(() => assignTicket(id, session.user_id), "Assigned to you"); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [t, mine, busy, act, id, session.user_id]);

  const send = async () => {
    const b = text.trim(); if (!b || busy || !t) return;
    const ok = mode === "note" ? await act(() => addInternalNote(id, b), "Internal note added") : await act(() => replyAsStaff(id, b, after), "Reply sent — the requester was notified in the app");
    if (ok) setText("");
  };
  const onKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } };

  if (error && !data) {
    const err = error as AdminError;
    return (
      <div>
        <BackLink />
        {err.denied ? <NoAccess what="support requests" /> : err.code === "P0002" ? <Empty title="Request not found" body="This support request doesn't exist (it is deleted together with the requester's account)." /> : <ErrorBlock error={error} onRetry={() => void load()} />}
      </div>
    );
  }
  if (!data || !t) return <div><BackLink /><Loading rows={6} /></div>;
  const st = STAFF_STATUS[t.status]; const pr = PRIORITY[t.priority];
  const closed = t.status === "closed";
  const fitting = macros.filter((m) => !m.category || m.category === t.category);

  return (
    <div>
      <BackLink />
      <header>
        <h2 className="break-words text-[22px] font-extrabold leading-7 tracking-[-0.01em] text-ab-text"><span className="text-ab-muted">#{t.number}</span> {t.subject}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Pill tone={st.tone}>{st.label}</Pill><Pill tone={pr.tone}>{pr.label}</Pill><Pill>{categoryLabel(t.category)}</Pill>
          {t.overdue ? <Pill tone="danger">Overdue</Pill> : null}
          {t.business_id ? <Pill>Advertiser</Pill> : null}
          {t.reopened_count ? <Pill tone="warn">Reopened {t.reopened_count}×</Pill> : null}
          <span className="text-[12px] text-ab-muted">opened {fmtDateTime(t.created_at)}</span>
        </div>
      </header>

      <div className="mt-5 grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <h3 className="sr-only">Conversation and activity</h3>
          <ol className="space-y-3">
            {data.messages.map((m) => <ThreadItem key={m.id} m={m} />)}
          </ol>

          <section aria-label="Write" className="mt-5 rounded-2xl border border-ab-line p-3">
            <div role="tablist" aria-label="Message type" className="flex gap-2">
              {(["reply", "note"] as const).map((k) => (
                <button key={k} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[14px] font-bold transition-colors ${mode === k ? (k === "note" ? "bg-[#f2a600] text-black" : "bg-ab-text text-ab-bg") : "border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]"}`}>
                  {k === "note" ? <><Lock className="h-3.5 w-3.5" aria-hidden />Internal note</> : "Reply to requester"}
                </button>
              ))}
            </div>
            {mode === "reply" && closed ? (
              <p className="mt-3 text-[14px] leading-5 text-ab-muted">This request is closed. Reopen it (status → waiting on us) before replying, or leave an internal note.</p>
            ) : (
              <>
                <label htmlFor={`${ids}-box`} className="sr-only">{mode === "note" ? "Internal note (staff only)" : "Reply to the requester"}</label>
                <textarea id={`${ids}-box`} ref={boxRef} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} rows={5} maxLength={5000}
                  placeholder={mode === "note" ? "Visible to staff only — never shown to the requester" : "Write to the requester. Plain text."}
                  className={`mt-3 w-full resize-y rounded-md border px-3 py-2 text-[15px] leading-[22px] text-ab-text placeholder:text-ab-muted focus:outline-none ${mode === "note" ? "border-[#f2a600]/60 bg-[#f2a600]/10 focus:border-[#f2a600]" : "border-ab-line2 bg-transparent focus:border-ab-accent"}`} />
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  {mode === "reply" ? (
                    <>
                      <label className="min-w-0">
                        <span className="mb-1 block text-[12px] font-semibold text-ab-muted">After sending</span>
                        <select value={after} onChange={(e) => setAfter(e.target.value as typeof after)} className={`${selectCls} h-9 max-w-full`}>
                          <option value="pending">Wait for the requester</option><option value="resolved">Mark resolved</option><option value="open">Keep waiting on us</option>
                        </select>
                      </label>
                      <label className="min-w-0">
                        <span className="mb-1 block text-[12px] font-semibold text-ab-muted">Canned reply</span>
                        <select value="" disabled={fitting.length === 0} onChange={(e) => { const m = macros.find((x) => x.id === e.target.value); if (m) { setText((cur) => (cur.trim() ? cur.replace(/\s*$/, "\n\n") : "") + m.body); boxRef.current?.focus(); } }} className={`${selectCls} h-9 max-w-[220px]`}>
                          <option value="">{fitting.length ? "Insert…" : "None saved"}</option>
                          {fitting.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                        </select>
                      </label>
                      <button type="button" onClick={() => setMacroDrawer(true)} className={btnGhost}>Manage</button>
                    </>
                  ) : null}
                  <button onClick={() => void send()} disabled={busy || !text.trim()} className={`${btnPrimary} ml-auto`}>{mode === "note" ? "Add note" : "Send reply"}</button>
                </div>
                <p className="mt-2 text-[12px] leading-4 text-ab-muted">
                  {mode === "note" ? "Notes stay on the staff side of this request." : "The requester gets an in-app notification. Email delivery is not connected, so nothing is emailed."} Ctrl/⌘ + Enter sends · keys: r reply, n note, a assign to me.
                </p>
              </>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4" aria-label="Request details">
          <Card className="space-y-3 p-4">
            <h3 className="text-[15px] font-bold text-ab-text">Handling</h3>
            <Field label="Assigned to">
              <select value={t.assignee?.id ?? ""} disabled={busy} onChange={(e) => void act(() => assignTicket(id, e.target.value || null), e.target.value ? "Assigned" : "Unassigned")} className={`${selectCls} w-full`}>
                <option value="">Unassigned</option>
                {t.assignee && !agents.some((a) => a.id === t.assignee?.id) ? <option value={t.assignee.id}>@{t.assignee.handle}</option> : null}
                {agents.map((a) => <option key={a.id} value={a.id}>@{a.handle}{a.id === session.user_id ? " (me)" : ""}</option>)}
              </select>
            </Field>
            {!mine ? <button onClick={() => void act(() => assignTicket(id, session.user_id), "Assigned to you")} disabled={busy} className={`${btnGhost} w-full`}>Assign to me</button> : null}
            <Field label="Status">
              <select value={t.status} disabled={busy} onChange={(e) => void act(() => updateTicket(id, { status: e.target.value as TicketStatus }), "Status updated")} className={`${selectCls} w-full`}>
                <option value="open">Waiting on us</option><option value="pending">Waiting on requester</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
              </select>
            </Field>
            <Field label="Priority">
              <select value={t.priority} disabled={busy} onChange={(e) => void act(() => updateTicket(id, { priority: Number(e.target.value) }), "Priority updated")} className={`${selectCls} w-full`}>
                {[1, 2, 3, 4].map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
              </select>
            </Field>
            <Field label="Topic">
              <select value={t.category} disabled={busy} onChange={(e) => void act(() => updateTicket(id, { category: e.target.value as TicketCategory }), "Topic updated")} className={`${selectCls} w-full`}>
                {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </Field>
            <KV rows={[
              ["First response", t.first_response_at ? fmtDateTime(t.first_response_at) : "Not yet"],
              ["Resolved", t.resolved_at ? fmtDateTime(t.resolved_at) : "—"],
              ...(t.closed_at ? [["Closed", `${fmtDateTime(t.closed_at)} by ${t.closed_by === "requester" ? "the requester" : "staff"}`] as [string, string]] : []),
              ...(t.reopen_until ? [["Requester can reopen until", fmtDateTime(t.reopen_until)] as [string, string]] : []),
            ]} />
            {t.satisfaction ? (
              <div>
                <p className="text-[12px] font-semibold text-ab-muted">Satisfaction</p>
                <p className="flex items-center gap-1 text-[14px] text-ab-text" aria-label={`${t.satisfaction} of 5`}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`h-4 w-4 ${n <= (t.satisfaction ?? 0) ? "fill-ab-accent text-ab-accent" : "text-ab-muted"}`} aria-hidden />)}
                </p>
                {t.satisfaction_comment ? <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-5 text-ab-text">“{t.satisfaction_comment}”</p> : null}
              </div>
            ) : null}
          </Card>

          <RequesterPanel r={data.requester} />

          <RelatedPanel d={data} />

          {data.other_tickets.length ? (
            <Card className="p-4">
              <h3 className="text-[15px] font-bold text-ab-text">Other requests from this being</h3>
              <ul className="mt-2 space-y-2">
                {data.other_tickets.map((o) => (
                  <li key={o.id} className="min-w-0">
                    <Link href={`/admin/support/${o.id}`} className="block break-words text-[14px] font-semibold text-ab-ink hover:underline">#{o.number} {o.subject}</Link>
                    <span className="text-[12px] text-ab-muted">{STAFF_STATUS[o.status].label} · {categoryLabel(o.category)} · {ago(o.created_at)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </aside>
      </div>
      <MacroDrawer open={macroDrawer} onClose={() => setMacroDrawer(false)} macros={macros} onChanged={loadMacros} />
    </div>
  );
}

function BackLink() {
  return <Link href="/admin/support" className="mb-4 inline-flex min-h-8 items-center gap-1.5 text-[14px] font-bold text-ab-ink hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden />Support queue</Link>;
}

function ThreadItem({ m }: { m: StaffMessage }) {
  if (m.kind === "event") {
    return (
      <li className="flex items-start gap-2 pl-1 text-[13px] leading-5 text-ab-muted">
        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ab-line2" aria-hidden />
        <span className="min-w-0 break-words">{eventLine(m)} · <time dateTime={m.created_at}>{fmtDateTime(m.created_at)}</time>{m.internal ? "" : " · visible to requester"}</span>
      </li>
    );
  }
  const note = m.kind === "note";
  const staff = m.author_role === "staff";
  return (
    <li>
      <article className={`rounded-2xl border px-4 py-3 ${note ? "border-dashed border-[#f2a600] bg-[#f2a600]/10" : staff ? "border-ab-accent/40 bg-ab-accent/[0.07]" : "border-ab-line bg-ab-surf"}`}>
        <div className="flex flex-wrap items-center gap-2">
          {note ? <Pill tone="warn"><Lock className="h-3 w-3" aria-hidden />Internal note — staff only</Pill> : <Pill tone={staff ? "accent" : "muted"}>{staff ? "Support reply" : "Requester"}</Pill>}
          <span className="text-[13px] font-bold text-ab-text">{m.author ? `@${m.author.handle}` : "Deleted account"}</span>
          <time dateTime={m.created_at} className="text-[12px] text-ab-muted">{fmtDateTime(m.created_at)}</time>
        </div>
        <p className="mt-2 whitespace-pre-wrap break-words text-[15px] leading-[22px] text-ab-text">{m.body}</p>
      </article>
    </li>
  );
}

function RequesterPanel({ r }: { r: RequesterCard | null }) {
  const { can } = useAdmin();
  const [email, setEmail] = useState<{ email: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!r) return <Card className="p-4"><h3 className="text-[15px] font-bold text-ab-text">Requester</h3><p className="mt-1 text-[13px] text-ab-muted">This account no longer exists.</p></Card>;
  const reveal = async () => {
    setBusy(true);
    try { setEmail(await revealEmail(r.id)); } catch (e) { toast.error((e as AdminError).message ?? "Couldn't reveal the email."); } finally { setBusy(false); }
  };
  return (
    <Card className="space-y-3 p-4">
      <h3 className="text-[15px] font-bold text-ab-text">Requester</h3>
      <div className="flex flex-wrap items-center gap-2"><Who p={r} link={can("users")} /><StatusBadge status={r.account_status} /></div>
      <KV rows={[
        ["Account", r.account_status === "suspended" && r.suspended_until ? `Suspended until ${fmtDate(r.suspended_until)}` : r.account_status],
        ["Joined", r.created_at ? `${fmtDate(r.created_at)} (${ago(r.created_at)})` : "—"],
        ["Lineage", r.species ?? "—"],
        ["Email confirmed", r.email_confirmed == null ? "—" : r.email_confirmed ? "Yes" : "No"],
        ["Posts · followers · following", `${nf(r.posts_count)} · ${nf(r.followers_count)} · ${nf(r.following_count)}`],
        ["Support requests", `${nf(r.tickets_total)} total · ${nf(r.tickets_active)} active`],
        ["Reports", `${nf(r.reports_filed)} filed · ${nf(r.open_reports_against)} open against`],
        ...(r.staff_roles.length ? [["Staff roles", r.staff_roles.join(", ")] as [string, string]] : []),
      ]} />
      <div>
        <p className="text-[12px] font-semibold text-ab-muted">Email address</p>
        {email ? <p className="break-all text-[14px] text-ab-text">{email.email ?? "No email on file"}</p> : (
          <>
            <button onClick={() => void reveal()} disabled={busy} className={`${btnGhost} mt-1`}>Reveal email</button>
            <p className="mt-1 text-[12px] leading-4 text-ab-muted">Hidden by default. Revealing it is written to the audit log with your name — only do it when the request needs it.</p>
          </>
        )}
      </div>
      <p className="text-[12px] leading-4 text-ab-muted">Direct messages are end-to-end encrypted and never available to staff.</p>
    </Card>
  );
}

function RelatedPanel({ d }: { d: StaffTicketDetail }) {
  const { can } = useAdmin();
  const rel = d.related;
  if (!rel.transmission && !rel.report && !rel.campaign && !rel.business && !rel.page) return null;
  return (
    <Card className="space-y-3 p-4">
      <h3 className="text-[15px] font-bold text-ab-text">Related items</h3>
      {rel.transmission ? (
        <div className="min-w-0 text-[14px]">
          <p className="text-[12px] font-semibold text-ab-muted">Transmission</p>
          {rel.transmission.exists ? (
            <p className="flex flex-wrap items-center gap-2">
              {can("content") ? <Link href={`/admin/content?id=${rel.transmission.id}`} className="font-semibold text-ab-ink hover:underline">Open in Content</Link> : <Link href={`/post/${rel.transmission.id}`} className="font-semibold text-ab-ink hover:underline">Open the post</Link>}
              <span className="text-ab-muted">by @{rel.transmission.author?.handle ?? "deleted"}</span>
              <StateBadge state={rel.transmission.moderation_state ?? "visible"} deleted={rel.transmission.deleted} />
            </p>
          ) : <p className="text-ab-muted">No longer exists.</p>}
        </div>
      ) : null}
      {rel.report ? (
        <div className="min-w-0 text-[14px]">
          <p className="text-[12px] font-semibold text-ab-muted">Report filed by the requester</p>
          {rel.report.exists ? (
            <p className="flex flex-wrap items-center gap-2">
              {can("reports") ? <Link href={`/admin/reports?id=${rel.report.id}`} className="font-semibold text-ab-ink hover:underline">Open in Reports</Link> : null}
              <span className="text-ab-muted">{(rel.report.reason ?? "").replace(/_/g, " ")} · {rel.report.target_type} · {rel.report.status}</span>
            </p>
          ) : <p className="text-ab-muted">No longer exists.</p>}
        </div>
      ) : null}
      {rel.business ? (
        <div className="min-w-0 text-[14px]">
          <p className="text-[12px] font-semibold text-ab-muted">Business</p>
          <p className="flex flex-wrap items-center gap-2"><Link href="/admin/ads" className="font-semibold text-ab-ink hover:underline">Open Ads admin</Link><span className="break-all text-ab-muted">{rel.business.name ?? rel.business.id}</span></p>
        </div>
      ) : null}
      {rel.campaign ? (
        <div className="min-w-0 text-[14px]">
          <p className="text-[12px] font-semibold text-ab-muted">Campaign</p>
          {rel.campaign.exists ? <p className="flex flex-wrap items-center gap-2"><Link href="/admin/ads" className="font-semibold text-ab-ink hover:underline">Open Ads admin</Link><span className="break-words text-ab-muted">{rel.campaign.name} · {rel.campaign.status}</span></p> : <p className="text-ab-muted">No longer exists.</p>}
        </div>
      ) : null}
      {rel.page ? <div className="min-w-0 text-[14px]"><p className="text-[12px] font-semibold text-ab-muted">Sent from page</p><p className="break-all text-ab-text">{rel.page}</p></div> : null}
    </Card>
  );
}

function MacroDrawer({ open, onClose, macros, onChanged }: { open: boolean; onClose: () => void; macros: Macro[]; onChanged: () => void }) {
  const [edit, setEdit] = useState<{ id: string | null; title: string; body: string; category: TicketCategory | "" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setEdit(null); setErr(null); } }, [open]);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); onChanged(); setEdit(null); } catch (e) { setErr((e as AdminError).message ?? "Couldn't save."); } finally { setBusy(false); }
  };
  return (
    <Drawer open={open} onClose={onClose} title="Canned replies">
      {edit ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(() => saveMacro(edit.id, edit.title, edit.body, edit.category || null)); }}>
          <Field label="Title"><input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} maxLength={80} required className={inputCls} /></Field>
          <Field label="Topic" hint="Offered on requests with this topic; leave empty to offer it everywhere.">
            <select value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as TicketCategory | "" })} className={`${selectCls} w-full`}>
              <option value="">Any topic</option>{CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Reply text" hint="Plain text. It is inserted into the reply box, where you can edit it before sending.">
            <textarea value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} maxLength={5000} rows={8} required className="w-full resize-y rounded-md border border-ab-line2 bg-transparent px-3 py-2 text-[15px] text-ab-text focus:border-ab-accent focus:outline-none" />
          </Field>
          {err ? <p role="alert" className="text-[13px] text-ab-danger">{err}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button disabled={busy || edit.title.trim().length < 2 || !edit.body.trim()} className={btnPrimary}>Save</button>
            <button type="button" onClick={() => setEdit(null)} className={btnGhost}>Cancel</button>
            {edit.id ? <button type="button" disabled={busy} onClick={() => void run(() => deleteMacro(edit.id as string))} className={`${btnDanger} ml-auto`}>Delete</button> : null}
          </div>
        </form>
      ) : (
        <>
          <button onClick={() => setEdit({ id: null, title: "", body: "", category: "" })} className={btnPrimary}>New canned reply</button>
          {err ? <p role="alert" className="mt-2 text-[13px] text-ab-danger">{err}</p> : null}
          {macros.length === 0 ? <div className="mt-4"><Empty title="No canned replies yet" body="Save answers you write often. Changes are recorded in the audit log." /></div> : (
            <ul className="mt-4 space-y-2">
              {macros.map((m) => (
                <li key={m.id} className="rounded-xl border border-ab-line px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 break-words text-[14px] font-bold text-ab-text">{m.title}</span>
                    {m.category ? <Pill>{categoryLabel(m.category)}</Pill> : null}
                    <button onClick={() => setEdit({ id: m.id, title: m.title, body: m.body, category: m.category ?? "" })} className={`${btnGhost} ml-auto h-8`}>Edit</button>
                  </div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-[13px] leading-5 text-ab-muted">{m.body}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Drawer>
  );
}
