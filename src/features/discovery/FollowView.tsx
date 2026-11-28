"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { suggestBeings } from "@/lib/api";
import { toAppError, type AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { BeingRow, RowsSkeleton, ScreenHeader, TabBar, useFollowStates } from "./ui";
import { Requests } from "./NotificationsView";
import { TribePicker } from "./ExploreView";

type Tab = "suggested" | "requests";

/** /follow — who to follow (ranked suggestions) and incoming follow requests. */
export function FollowView() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, unread, loading: authLoading } = useAuth();
  const tab: Tab = params.get("tab") === "requests" && user ? "requests" : "suggested";
  const [list, setList] = useState<{ items: Profile[]; loading: boolean; error: AppError | null }>({ items: [], loading: true, error: null });
  const states = useFollowStates(list.items.map((p) => p.id));

  const load = () => {
    setList((l) => ({ ...l, loading: true, error: null }));
    suggestBeings(30).then((items) => setList({ items, loading: false, error: null })).catch((e) => setList({ items: [], loading: false, error: toAppError(e) }));
  };
  useEffect(() => { if (!authLoading) load(); }, [authLoading, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Follow" sub="Beings on Alienbook" back border={!user} />
      {user ? (
        <div className="border-b border-ab-line">
          <TabBar label="Follow" active={tab} onPick={(k) => router.replace(k === "requests" ? "/follow?tab=requests" : "/follow", { scroll: false })}
            tabs={[{ key: "suggested", label: "Who to follow" }, { key: "requests", label: unread.follow_requests ? `Requests (${unread.follow_requests})` : "Requests" }]} />
        </div>
      ) : null}
      {tab === "requests" ? <Requests messageRequests={unread.message_requests} standalone /> : (
        <>
          {list.loading ? <RowsSkeleton rows={8} /> : list.error ? <EmptyState tone="error" title="The signal dropped" body={list.error.message} action="Try again" onAction={load} />
            : list.items.length === 0 ? <EmptyState title="You're following everyone we'd suggest" body="Search for beings by name or @handle to find more." action="Search" href="/explore?tab=beings" />
            : list.items.map((p) => <BeingRow key={p.id} being={p} state={states[p.id]} />)}
          {!list.loading ? <TribePicker /> : null}
        </>
      )}
    </main>
  );
}
