"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader } from "@/features/discovery/ui";
import { SignInPrompt } from "@/features/extras/shared/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { toAppError, type AppError } from "@/lib/errors";
import { myTickets } from "./api";
import { TicketRow } from "./SupportHome";
import { ghostBtn } from "./shared";
import type { MyTicketList } from "./types";

const FILTERS = [{ key: "all", label: "All" }, { key: "active", label: "Active" }, { key: "done", label: "Resolved" }] as const;
type Filter = (typeof FILTERS)[number]["key"];

export function TicketsList() {
  const { user, loading } = useAuth();
  const [filter, setFilter] = useState<Filter>("all");
  const [data, setData] = useState<MyTicketList | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [more, setMore] = useState(false);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!user) return;
    let on = true; setData(null); setError(null);
    myTickets(filter).then((r) => on && setData(r)).catch((e) => on && setError(toAppError(e)));
    return () => { on = false; };
  }, [user, filter, nonce]);
  const loadMore = async () => {
    if (!data?.next) return; setMore(true);
    try { const r = await myTickets(filter, data.next); setData({ items: [...data.items, ...r.items], next: r.next }); }
    catch (e) { setError(toAppError(e)); } finally { setMore(false); }
  };

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Your requests" sub="Conversations with the support team" back
        action={user ? <Link href="/support#contact" className="inline-flex h-9 items-center rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">New request</Link> : undefined} />
      {loading ? <CenterSpinner /> : !user ? (
        <SignInPrompt title="Your support requests" body="Sign in to see the requests you sent and the answers from the support team." next="/support/tickets" />
      ) : (
        <div className="max-w-[760px]">
          <div role="radiogroup" aria-label="Filter requests" className="flex gap-2 border-b border-ab-line px-4 py-3">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="radio" aria-checked={filter === f.key} onClick={() => setFilter(f.key)}
                className={`h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold transition-colors ${filter === f.key ? "bg-ab-text text-ab-bg" : "bg-ab-surf2 text-ab-text hover:bg-ab-text/[0.08]"}`}>{f.label}</button>
            ))}
          </div>
          {error ? <EmptyState tone="error" title="Couldn't load your requests" body={error.message} action="Retry" onAction={() => setNonce((n) => n + 1)} />
            : !data ? <CenterSpinner />
            : data.items.length === 0 ? (
              <EmptyState title={filter === "all" ? "No requests yet" : "Nothing here"} body={filter === "all" ? "When you contact support, the conversation shows up here." : "No requests match this filter."} action="Contact support" href="/support#contact" />
            ) : (
              <>
                <ul>{data.items.map((t) => <TicketRow key={t.id} t={t} />)}</ul>
                {data.next ? <div className="flex justify-center p-4"><button onClick={loadMore} disabled={more} className={ghostBtn}>{more ? <Spinner size={5} /> : "Load more"}</button></div> : null}
              </>
            )}
        </div>
      )}
    </main>
  );
}
