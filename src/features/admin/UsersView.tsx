"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { useAdmin } from "./AdminShell";
import { listUsers } from "./api";
import { Chips, Empty, ErrorBlock, Loading, NoAccess, RoleBadge, Who, ago, btnGhost, fmtDate, inputCls, nf } from "./ui";
import type { UserFilter, UserList, UserRow } from "./types";

const FILTERS: { key: UserFilter; label: string }[] = [
  { key: "all", label: "All" }, { key: "real", label: "Real" }, { key: "demo", label: "Demo" }, { key: "test", label: "Test" },
  { key: "staff", label: "Staff" }, { key: "suspended", label: "Suspended" }, { key: "banned", label: "Banned" }, { key: "deactivated", label: "Deactivated" },
];

export function UsersView() {
  const { can } = useAdmin();
  const allowed = can("users");
  // Mounted client-side only (inside the staff shell), so the address bar is safe to read here.
  const [filter, setFilter] = useState<UserFilter>(() => {
    const f = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("filter");
    return FILTERS.some((x) => x.key === f) ? (f as UserFilter) : "all";
  });
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [byEmail, setByEmail] = useState(false);
  const [data, setData] = useState<UserList | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => { const t = setTimeout(() => setQuery(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => {
    if (!allowed) return;
    if (byEmail && query.length < 3) { setData((d) => d ? { ...d, items: [], next: null } : d); return; }
    let on = true; setError(null);
    listUsers({ q: query, filter, byEmail }).then((r) => on && setData(r)).catch((e) => on && setError(e));
    return () => { on = false; };
  }, [query, filter, byEmail, allowed, nonce]);

  if (!allowed) return <NoAccess what="user records" />;
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await listUsers({ q: query, filter, byEmail, before: data.next.before, beforeId: data.next.before_id }); setData({ ...r, items: [...data.items, ...r.items] }); }
    catch (e) { setError(e); } finally { setMore(false); }
  };

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <label className="relative block flex-1">
          <span className="sr-only">{byEmail ? "Search by email" : "Search by handle or display name"}</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ab-muted" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={byEmail ? "Email contains… (searches are audited)" : "Handle or display name"} className={`${inputCls} pl-9`} />
        </label>
        {can("emails") ? (
          <label className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-ab-text">
            <input type="checkbox" checked={byEmail} onChange={(e) => setByEmail(e.target.checked)} className="h-4 w-4 accent-[var(--ab-accent)]" />
            Search email
          </label>
        ) : null}
      </div>
      <div className="mt-3"><Chips label="Filter users" options={FILTERS} value={filter} onChange={setFilter} counts={data?.counts} /></div>
      {byEmail ? <p className="mt-2 text-[12px] text-ab-muted">Email searches are written to the audit log with your handle and the query.</p> : null}

      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={() => setNonce((n) => n + 1)} /> : !data ? <Loading rows={8} /> : data.items.length === 0 ? (
          <Empty title={byEmail && query.length < 3 ? "Type at least 3 characters" : "No beings match"} body={query ? "Try a different search or filter." : "Nothing in this filter yet."} />
        ) : (
          <>
            <div className="hidden grid-cols-[minmax(0,1fr)_120px_120px_80px_80px] gap-3 px-4 pb-2 text-[12px] font-semibold text-ab-muted md:grid">
              <span>Being</span><span>Joined</span><span>Last active</span><span className="text-right">Posts</span><span className="text-right">Reports</span>
            </div>
            <ul className="divide-y divide-ab-line overflow-hidden rounded-2xl border border-ab-line">
              {data.items.map((u) => <UserRowItem key={u.id} u={u} />)}
            </ul>
            {data.next ? <div className="mt-4 flex justify-center"><button onClick={loadMore} disabled={more} className={btnGhost}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
          </>
        )}
      </div>
    </div>
  );
}

function UserRowItem({ u }: { u: UserRow }) {
  return (
    <li className="relative transition-colors hover:bg-ab-text/[0.03]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:grid-cols-[minmax(0,1fr)_120px_120px_80px_80px]">
        <div className="min-w-0">
          <Who p={u} link={false} />
          {u.roles.length ? <div className="ml-[42px] mt-1 flex flex-wrap gap-1">{u.roles.map((r) => <RoleBadge key={r} role={r} />)}</div> : null}
        </div>
        <span className="hidden text-[13px] text-ab-muted md:block">{fmtDate(u.created_at)}</span>
        <span className="hidden text-[13px] text-ab-muted md:block">{ago(u.last_active_at)}</span>
        <span className="hidden text-right text-[13px] tabular-nums text-ab-text md:block">{nf(u.posts_count)}</span>
        <span className={`text-right text-[13px] tabular-nums ${u.open_reports ? "font-bold text-ab-danger" : "text-ab-muted"}`}>
          <span className="md:hidden">{u.open_reports ? `${u.open_reports} open` : ""}</span><span className="hidden md:inline">{nf(u.open_reports)}</span>
        </span>
      </div>
      <Link href={`/admin/users/${u.id}`} className="absolute inset-0" aria-label={`Open @${u.handle}`} />
    </li>
  );
}
