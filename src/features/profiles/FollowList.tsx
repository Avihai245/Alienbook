"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BackHeader } from "@/features/thread/PostDetail";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { CenterSpinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/AuthProvider";
import { followUser, getFollowList, unfollowUser } from "@/lib/api";
import { emitFollowChanged } from "@/features/posts/events";
import { toast } from "@/components/ui/toast";
import { toAppError, type AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { GuideBadge } from "@/components/ui/GuideBadge";

type Row = Profile & { viewer_following: boolean };

export function FollowList({ handle, kind }: { handle: string; kind: "followers" | "following" }) {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [hidden, setHidden] = useState<"blocked" | "unavailable" | "protected" | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const load = () => { setRows(null); setError(null); getFollowList(handle, kind).then((r) => { setRows(r.items); setHidden(r.private ? r.reason ?? "protected" : null); setNext((r.next?.before as string) ?? null); }).catch((e) => setError(toAppError(e))); };
  useEffect(load, [handle, kind, user?.id]);
  const more = async () => { if (!next) return; const r = await getFollowList(handle, kind, next); setRows((x) => [...(x ?? []), ...r.items]); setNext((r.next?.before as string) ?? null); };
  const toggle = async (r: Row) => {
    try {
      if (r.viewer_following) { await unfollowUser(r.id); emitFollowChanged(r.id, "none"); }
      else { const s = await followUser(r.id); emitFollowChanged(r.id, s.state); if (s.state === "requested") { toast("Request sent"); return; } }
      setRows((xs) => xs?.map((x) => (x.id === r.id ? { ...x, viewer_following: !r.viewer_following } : x)) ?? null);
    } catch (e) { toast.error("Couldn't update", (e as AppError).message); }
  };
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title={`@${handle}`} sub={kind === "followers" ? "Followers" : "Following"} />
      <div role="tablist" className="flex border-b border-ab-line">
        {(["followers", "following"] as const).map((k) => (
          <Link key={k} role="tab" aria-selected={k === kind} href={`/profile/${handle}/${k}`} className={`relative flex h-[53px] flex-1 items-center justify-center text-[15px] ${k === kind ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
            {k === "followers" ? "Followers" : "Following"}{k === kind ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
          </Link>
        ))}
      </div>
      {error ? <EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={load} />
        : rows === null ? <CenterSpinner />
        : hidden === "protected" ? <EmptyState title="This list is protected" body={`Only approved followers can see who @${handle} follows and who follows them.`} action="Back to profile" href={`/profile/${handle}`} />
        : hidden === "blocked" ? <EmptyState title="This list isn't available" body={`You can't see @${handle}'s followers or following.`} />
        : hidden === "unavailable" ? <EmptyState title="This list isn't available" body="This account is not active." />
        : rows.length === 0 ? <EmptyState title={kind === "followers" ? "No followers yet" : "Not following anyone yet"} body={kind === "followers" ? "When someone follows this being, they'll show up here." : "People this account follows will show up here."} /> : (
        <ul>
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-3 border-b border-ab-line px-4 py-3">
              <Link href={`/profile/${r.handle}`} aria-label={`@${r.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full"><BeingAvatar being={r} /></Link>
              <Link href={`/profile/${r.handle}`} className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-ab-text">{r.display_name}{r.is_demo ? <GuideBadge className="ml-1 align-[-3px]" size={14} /> : null}</p>
                <p className="truncate text-[15px] text-ab-muted">@{r.handle}</p>
                {r.bio ? <p className="mt-1 line-clamp-2 text-[15px] text-ab-text">{r.bio}</p> : null}
              </Link>
              {user && user.id !== r.id ? <button onClick={() => toggle(r)} className={r.viewer_following ? "h-8 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text" : "h-8 rounded-full bg-ab-text px-4 text-[14px] font-bold text-ab-bg"}>{r.viewer_following ? "Following" : "Follow"}</button> : null}
            </li>
          ))}
          {next ? <li><button onClick={more} className="w-full py-4 text-[15px] font-semibold text-ab-ink">Show more</button></li> : null}
        </ul>
      )}
    </main>
  );
}
