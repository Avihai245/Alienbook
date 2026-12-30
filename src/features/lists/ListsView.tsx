"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { List, Pin, Plus } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/AuthProvider";
import { BackHeader } from "@/features/thread/PostDetail";
import { pluralize } from "@/lib/format";
import type { AppError } from "@/lib/errors";
import { myLists, type ListSummary } from "@/features/social/api";
import { ListDialog } from "./ListDialog";

export function ListsView() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [lists, setLists] = useState<ListSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const load = useCallback(() => { setError(null); myLists().then(setLists).catch((e) => setError((e as AppError).message)); }, []);
  useEffect(() => { if (user) load(); }, [user, load]);
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="Lists" />
      {!user && !loading ? <EmptyState title="Sign in to make lists" body="A list is a timeline of only the people you choose." action="Sign in" href="/auth?next=/lists" />
        : error ? <EmptyState tone="error" title="The signal dropped" body={error} action="Try again" onAction={load} />
        : lists === null ? <CenterSpinner />
        : (
          <>
            {lists.length ? <button onClick={() => setCreating(true)} className="flex w-full items-center gap-3 border-b border-ab-line px-4 py-4 text-left text-[15px] font-bold text-ab-ink hover:bg-ab-text/[0.03]"><Plus className="h-5 w-5" aria-hidden />New list</button>
              : <EmptyState title="Make your first list" body="Group people by topic and read only their posts. Lists are private to you." action="New list" onAction={() => setCreating(true)} />}
            {lists.map((l) => (
              <Link key={l.id} href={`/lists/${l.id}`} className="flex items-center gap-3 border-b border-ab-line px-4 py-3 hover:bg-ab-text/[0.03]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ab-accent/15 text-ab-ink"><List className="h-5 w-5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-[15px] font-bold text-ab-text">{l.name}</span><span className="block truncate text-[13px] text-ab-muted">{pluralize(l.member_count, "person", "people")}{l.description ? ` · ${l.description}` : ""}</span></span>
                {l.pinned ? <Pin className="h-4 w-4 shrink-0 text-ab-muted" aria-label="Shown on Home" /> : null}
              </Link>
            ))}
          </>
        )}
      {creating ? <ListDialog onClose={() => setCreating(false)} onSaved={(l) => router.push(`/lists/${l.id}`)} /> : null}
    </main>
  );
}
