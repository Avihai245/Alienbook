"use client";
import { useEffect, useState } from "react";
import { Download, Lock, LockOpen, Search } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { PAGE, adminWaitlist, exportWaitlist, letIn, putBack, removeEntry, type WaitAdmin, type WaitFilter, type WaitRow } from "@/features/waitlist/api";
import { csv } from "@/features/waitlist/csv";
import { useAdmin } from "./AdminShell";
import { updateSetting } from "./api";
import { Card, Chips, Empty, ErrorBlock, Loading, NoAccess, Pill, ReasonDialog, Section, Stat, ago, btnGhost, btnPrimary, inputCls, isoDay, nf } from "./ui";

const FILTERS: { key: WaitFilter; label: string }[] = [{ key: "waiting", label: "Waiting" }, { key: "approved", label: "Let in, no account yet" }, { key: "joined", label: "Has an account" }];
type Ask = { title: string; body: string; label: string; danger?: boolean; run: () => Promise<void> };
const people = (n: number) => `${nf(n)} ${n === 1 ? "person" : "people"}`;

export function WaitlistView() {
  const { can } = useAdmin();
  const allowed = can("settings");
  const [filter, setFilter] = useState<WaitFilter>("waiting");
  const [q, setQ] = useState(""), [query, setQuery] = useState("");
  const [data, setData] = useState<WaitAdmin | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const [next, setNext] = useState("100");
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 400); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    if (!allowed) return;
    let on = true; setError(null);
    adminWaitlist(query, filter).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [allowed, query, filter, nonce]);

  if (!allowed) return <NoAccess what="the waitlist" />;
  if (error) return <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} />;
  if (!data) return <Loading rows={6} />;

  const { counts: c, locked } = data;
  const reload = () => setNonce((n) => n + 1);
  const act = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await f(); toast(done); reload(); } catch (e) { toast.error("Couldn't do that", (e as Error).message); } finally { setBusy(false); }
  };
  const n = Math.floor(Number(next));
  const askNext = (count: number) => setAsk({
    title: `Let in ${people(count)}?`, label: "Let them in",
    body: "They can create an account with the email they joined with. No email is sent from here: download the list to write to them.",
    run: async () => { const did = await letIn({ next: count }); toast(`${people(did)} let in`); reload(); },
  });
  const askLock = () => setAsk(locked
    ? { title: "Open the site to everyone?", label: "Open the site", body: "Anyone can look around and create an account, on the list or not.", run: async () => { await updateSetting("registration.waitlist_only", false); toast("The site is open"); reload(); } }
    : { title: "Lock the site?", label: "Lock the site", danger: true, body: "Visitors, search engines and shared links go to the waitlist. Only people you let in can create an account. Members who already have one keep using the site.", run: async () => { await updateSetting("registration.waitlist_only", true); toast("The site is locked"); reload(); } });
  const download = () => act(async () => {
    const rows = await exportWaitlist();
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv(["email", "status", "friends", "source", "joined", "let in"], rows.map((r) => [r.email, r.approved_at ? "let in" : "waiting", r.friends, r.source, r.created_at, r.approved_at]))], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = `alienbook-waitlist-${isoDay(new Date())}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "Downloaded");
  const more = async () => {
    setBusy(true);
    try { const r = await adminWaitlist(query, filter, data.items.length); setData({ ...r, items: [...data.items, ...r.items.filter((x) => !data.items.some((y) => y.id === x.id))] }); }
    catch (e) { toast.error("Couldn't load more", (e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${locked ? "bg-ab-accent text-ab-onaccent" : "bg-ab-text/[0.08] text-ab-text"}`}>{locked ? <Lock className="h-5 w-5" aria-hidden /> : <LockOpen className="h-5 w-5" aria-hidden />}</span>
        <div className="min-w-0 flex-1"><h2 className="text-[17px] font-bold text-ab-text">{locked ? "The site is locked" : "The site is open to everyone"}</h2><p className="text-[14px] leading-5 text-ab-muted">{locked ? "Visitors see only the waitlist. Members and people you let in get everything." : "The waitlist page works, but visitors can still use the site and sign up without it."}</p></div>
        <button type="button" onClick={askLock} className={locked ? btnGhost : btnPrimary}>{locked ? "Open to everyone" : "Lock the site"}</button>
      </Card>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Joined the waitlist" value={nf(c.total)} sub={`${nf(c.today)} in the last 24 hours`} />
        <Stat label="Waiting" value={nf(c.waiting)} />
        <Stat label="Let in" value={nf(c.approved + c.joined)} sub={`${nf(c.joined)} created an account`} />
        <Stat label="Brought by a friend" value={nf(c.by_friends)} />
      </div>
      {data.sources.length ? <p className="mt-3 text-[14px] leading-6 text-ab-muted">Where they came from: {data.sources.map((s) => `${s.source} ${nf(s.n)}`).join(" · ")}</p> : null}

      <Section title="Let people in" sub="From the front of the line. Nobody gets in on their own.">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="wl-next" className="text-[15px] text-ab-text">The next</label>
          <input id="wl-next" type="number" min={1} value={next} onChange={(e) => setNext(e.target.value)} className={`${inputCls} !w-24`} />
          <button type="button" className={btnPrimary} disabled={!(n >= 1) || !c.waiting} onClick={() => askNext(Math.min(n, c.waiting))}>Let in</button>
          <button type="button" className={btnGhost} disabled={!c.waiting} onClick={() => askNext(c.waiting)}>Let in everyone waiting</button>
        </div>
      </Section>

      <Section title="The list" actions={<button type="button" onClick={() => void download()} disabled={busy || !c.total} className={btnGhost}><Download className="h-4 w-4" aria-hidden />Download (CSV)</button>}>
        <label className="relative block"><span className="sr-only">Search by email</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Search by email" className={`${inputCls} pl-9`} /></label>
        <div className="mt-3"><Chips label="Filter the list" options={FILTERS} value={filter} onChange={setFilter} counts={c} /></div>
        <div className="mt-3">
          {data.items.length === 0 ? <Empty title={query ? "No email matches" : "Nobody here yet"} /> : (
            <ul className="divide-y divide-ab-line overflow-hidden rounded-2xl border border-ab-line">
              {data.items.map((r) => <Row key={r.id} r={r} busy={busy}
                onLetIn={() => void act(() => letIn({ ids: [r.id] }), `${r.email} is in`)} onBack={() => void act(() => putBack(r.id), "Back on the waitlist")}
                onRemove={() => setAsk({ title: "Remove from the waitlist?", body: `${r.email} is deleted from the list and loses their place.`, label: "Remove", danger: true, run: async () => { await removeEntry(r.id); toast("Removed"); reload(); } })} />)}
            </ul>
          )}
          {data.items.length > 0 && data.items.length % PAGE === 0 ? <div className="mt-4 flex justify-center"><button type="button" onClick={() => void more()} disabled={busy} className={btnGhost}>Load more</button></div> : null}
        </div>
      </Section>
      {ask ? <ReasonDialog open hideReason onClose={() => setAsk(null)} title={ask.title} body={ask.body} confirmLabel={ask.label} danger={ask.danger} onConfirm={ask.run} /> : null}
    </div>
  );
}

function Row({ r, busy, onLetIn, onBack, onRemove }: { r: WaitRow; busy: boolean; onLetIn: () => void; onBack: () => void; onRemove: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
      {r.place ? <span className="w-10 shrink-0 text-[15px] font-bold tabular-nums text-ab-muted">{nf(r.place)}</span> : null}
      <div className="min-w-0 flex-1 basis-[200px]">
        <p className="truncate text-[15px] font-bold text-ab-text" title={r.email}>{r.email}</p>
        <p className="text-[13px] text-ab-muted">Joined {ago(r.created_at)}{r.source ? ` from ${r.source}` : ""}{r.friends ? ` · brought ${people(r.friends)}` : ""}</p>
      </div>
      {r.account ? <Pill tone="accent">Has an account</Pill> : null}
      <div className="flex gap-2">
        {r.approved_at ? (r.account ? null : <button type="button" onClick={onBack} disabled={busy} className={btnGhost}>Put back</button>) : <button type="button" onClick={onLetIn} disabled={busy} className={btnPrimary}>Let in</button>}
        <button type="button" onClick={onRemove} disabled={busy} className={btnGhost}>Remove</button>
      </div>
    </li>
  );
}
