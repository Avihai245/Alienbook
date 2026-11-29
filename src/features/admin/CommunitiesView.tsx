"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { addNote, getCommunity, listCommunities, listUsers, moderateCommunity, transferCommunity } from "./api";
import {
  ActionList, Card, Chips, Drawer, Empty, ErrorBlock, Field, KV, Loading, NoAccess, NotesPanel, Pill, ReasonDialog, Section, Who,
  btnDanger, btnGhost, btnPrimary, fmtDate, fmtDateTime, inputCls, nf, useAsync,
} from "./ui";
import type { CommunityList, CommunityRow, MiniProfile } from "./types";

type St = "all" | "active" | "suspended" | "archived" | "reported";
const STATUS: { key: St; label: string }[] = [{ key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "suspended", label: "Suspended" }, { key: "archived", label: "Archived" }, { key: "reported", label: "Reported" }];

function StatusPill({ s }: { s: CommunityRow["status"] }) {
  return s === "active" ? null : <Pill tone={s === "suspended" ? "danger" : "muted"}>{s}</Pill>;
}

export function CommunitiesView() {
  const { can } = useAdmin();
  const allowed = can("communities");
  const sp = useSearchParams(); const router = useRouter(); const pathname = usePathname();
  const openId = sp.get("id");
  const [status, setStatus] = useState<St>("all");
  const [q, setQ] = useState(""); const [query, setQuery] = useState("");
  const [data, setData] = useState<CommunityList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    if (!allowed) return;
    let on = true; setError(null);
    listCommunities(query, status).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [query, status, allowed, nonce]);
  if (!allowed) return <NoAccess what="community moderation" />;
  const open = (id: string | null) => { const u = new URLSearchParams(sp.toString()); if (id) u.set("id", id); else u.delete("id"); router.replace(`${pathname}${u.toString() ? "?" + u : ""}`, { scroll: false }); };
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listCommunities(query, status, data.next.offset); setData({ ...r, items: [...data.items, ...r.items] }); } catch (e) { setError(e); } finally { setMore(false); }
  };
  return (
    <div>
      <label className="relative block">
        <span className="sr-only">Search communities</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or address" className={`${inputCls} pl-9`} />
      </label>
      <div className="mt-3"><Chips label="Community status" options={STATUS} value={status} onChange={setStatus} counts={data?.counts} /></div>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={5} /> : data.items.length === 0 ? <Empty title="No communities here" /> : (
          <>
            <ul className="divide-y divide-ab-line overflow-hidden rounded-2xl border border-ab-line">
              {data.items.map((c) => (
                <li key={c.id} className="relative px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.accent ?? "var(--ab-line2)" }} aria-hidden />
                    <span className="truncate text-[15px] font-bold text-ab-text">{c.name}</span>
                    <span className="text-[13px] text-ab-muted">c/{c.slug}</span><Pill>{c.visibility}</Pill><StatusPill s={c.status} />
                    {c.owner?.is_demo ? <Pill title="Owned by a demo profile">demo owner</Pill> : null}
                    {c.open_reports + c.content_reports ? <Pill tone="danger">{c.open_reports + c.content_reports} open reports</Pill> : null}
                  </div>
                  <p className="mt-1 text-[13px] text-ab-muted">
                    {nf(c.member_count)} members{c.members_actual !== c.member_count ? ` (${nf(c.members_actual)} membership rows)` : ""} · {nf(c.posts)} posts · {nf(c.mods)} mods · owner @{c.owner?.handle ?? "—"} · created {fmtDate(c.created_at)}
                  </p>
                  <button className="absolute inset-0" onClick={() => open(c.id)} aria-label={`Open ${c.name}`} />
                </li>
              ))}
            </ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
          </>
        )}
      </div>
      {openId ? <CommunityDrawer id={openId} onClose={() => open(null)} onChanged={() => setNonce((n) => n + 1)} /> : null}
    </div>
  );
}

function CommunityDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { can } = useAdmin();
  const { data, error, reload } = useAsync(() => getCommunity(id), [id]);
  const [dlg, setDlg] = useState<null | "suspend" | "restore" | "archive" | "transfer">(null);
  const [heir, setHeir] = useState<MiniProfile | null>(null);
  const c = data?.community;
  const after = async (m: string) => { toast(m); onChanged(); await reload(); };
  return (
    <Drawer open onClose={onClose} title={c?.name ?? "Community"}>
      {error ? <ErrorBlock error={error} onRetry={reload} /> : !data || !c ? <Loading rows={4} /> : (
        <div>
          <div className="flex flex-wrap items-center gap-2"><span className="text-[15px] text-ab-muted">c/{c.slug}</span><Pill>{c.visibility}</Pill><StatusPill s={c.status} /></div>
          {c.description ? <p className="mt-2 whitespace-pre-wrap break-words text-[14px] text-ab-text">{c.description}</p> : null}
          {can("moderate") ? (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-ab-line pt-4">
              {c.status !== "suspended" ? <button className={btnDanger} onClick={() => setDlg("suspend")}>Suspend</button> : null}
              {c.status !== "active" ? <button className={btnPrimary} onClick={() => setDlg("restore")}>Restore</button> : null}
              {c.status !== "archived" ? <button className={btnGhost} onClick={() => setDlg("archive")}>Archive</button> : null}
              {can("transfer_community") ? <button className={btnGhost} onClick={() => { setHeir(null); setDlg("transfer"); }}>Transfer owner</button> : null}
            </div>
          ) : null}
          <Section title="Details">
            <KV rows={[
              ["Owner", c.owner ? `@${c.owner.handle}${c.owner.is_demo ? " (demo)" : ""}` : "—"], ["Created", fmtDateTime(c.created_at)],
              ["Members", `${nf(c.member_count)} (counter) · ${nf(c.members_actual)} rows`], ["Posts", nf(c.posts)], ["Topic", c.topic ?? "—"],
              ["Open reports", `${nf(c.open_reports)} on the community · ${nf(c.content_reports)} on its posts`],
            ]} />
            <p className="mt-2 text-[12px] text-ab-muted">Suspended communities are hidden with their posts; archived ones stay readable but accept no new members.</p>
          </Section>
          <Section title="Owner & moderators">
            <ul className="space-y-2">{data.moderators.map((m) => <li key={m.id} className="flex items-center justify-between gap-2"><Who p={m} /><Pill tone={m.role === "owner" ? "accent" : "muted"}>{m.role}</Pill></li>)}</ul>
          </Section>
          <Section title={`Active reports (${data.reports.length})`}>
            {data.reports.length === 0 ? <p className="text-[13px] text-ab-muted">No open reports on this community or its posts.</p> : (
              <ul className="divide-y divide-ab-line rounded-2xl border border-ab-line">{data.reports.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[13px]"><Pill>{r.target_type}</Pill><b className="text-ab-text">{r.reason}</b><span className="text-ab-muted">@{r.reporter?.handle ?? "deleted"} · {fmtDateTime(r.created_at)}</span><Link href={`/admin/reports?id=${r.id}`} className="ml-auto font-semibold text-ab-ink hover:underline">Open</Link></li>
              ))}</ul>
            )}
          </Section>
          <Section title="Moderation history"><ActionList items={data.moderation} /></Section>
          <Section title="Staff notes"><NotesPanel notes={data.notes} canAdd={can("notes")} onAdd={async (b) => { await addNote("community", c.id, b); await reload(); }} /></Section>

          {dlg === "suspend" || dlg === "restore" || dlg === "archive" ? (
            <ReasonDialog open onClose={() => setDlg(null)} title={`${dlg[0].toUpperCase()}${dlg.slice(1)} ${c.name}`} confirmLabel={dlg[0].toUpperCase() + dlg.slice(1)}
              danger={dlg === "suspend"} reasonRequired={dlg !== "restore"} reasonLabel="Reason (shown to the owner and kept in the audit log)"
              onConfirm={async (r) => { await moderateCommunity(c.id, dlg, r || null); await after("Community updated"); }} />
          ) : null}
          {dlg === "transfer" ? (
            <ReasonDialog open onClose={() => setDlg(null)} title="Transfer ownership" confirmLabel={heir ? `Make @${heir.handle} the owner` : "Pick a new owner"} reasonRequired disabled={!heir}
              reasonLabel="Reason (shown to both beings and kept in the audit log)" body="The current owner stays on as a moderator."
              onConfirm={async (r) => { if (!heir) throw new Error("Pick a new owner first"); await transferCommunity(c.id, heir.id, r); await after("Ownership transferred"); }}>
              <OwnerPicker value={heir} onChange={setHeir} exclude={c.owner?.id} />
            </ReasonDialog>
          ) : null}
        </div>
      )}
    </Drawer>
  );
}

function OwnerPicker({ value, onChange, exclude }: { value: MiniProfile | null; onChange: (p: MiniProfile | null) => void; exclude?: string }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<MiniProfile[] | null>(null);
  useEffect(() => {
    const term = q.trim(); if (term.length < 2) { setItems(null); return; }
    let on = true;
    const t = setTimeout(() => { listUsers({ q: term, filter: "all", limit: 6 }).then((r) => on && setItems(r.items.filter((x) => x.id !== exclude))).catch(() => on && setItems([])); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [q, exclude]);
  if (value) return <Card className="flex items-center justify-between gap-2 p-3"><Who p={value} link={false} /><button className={btnGhost} onClick={() => onChange(null)}>Change</button></Card>;
  return (
    <Field label="New owner">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search handle or name" className={inputCls} />
      {items ? (items.length === 0 ? <p className="mt-2 text-[13px] text-ab-muted">No matches.</p> : (
        <ul className="mt-2 divide-y divide-ab-line rounded-xl border border-ab-line">{items.map((p) => (
          <li key={p.id}><button type="button" onClick={() => onChange(p)} className="w-full px-3 py-2 text-left hover:bg-ab-text/[0.04]"><Who p={p} link={false} size={28} /></button></li>
        ))}</ul>
      )) : null}
    </Field>
  );
}
