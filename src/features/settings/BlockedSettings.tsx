"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { RowsSkeleton, TabBar, DemoTag } from "@/features/discovery/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { listMySafety, setBlock, setMute } from "@/lib/api";
import { toAppError, type AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { SettingsPage } from "./ui";

type Tab = "blocked" | "muted" | "words";
type Safety = { blocked: Profile[]; muted_beings: Profile[]; muted_keywords: string[] };

/** /settings/blocked — server-side blocks and mutes (list_my_safety) with undo. */
export function BlockedSettings() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("blocked");
  const [data, setData] = useState<Safety | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => listMySafety().then((d) => { setData(d); setError(null); }).catch((e) => setError(toAppError(e)));
  useEffect(() => { if (user) void load(); }, [user]);

  const undo = async (kind: Tab, target: string, label: string) => {
    setBusy(target);
    try {
      if (kind === "blocked") await setBlock(target, false); else await setMute(kind === "words" ? "keyword" : "being", target, false);
      setData((d) => d && ({
        blocked: kind === "blocked" ? d.blocked.filter((p) => p.id !== target) : d.blocked,
        muted_beings: kind === "muted" ? d.muted_beings.filter((p) => p.id !== target) : d.muted_beings,
        muted_keywords: kind === "words" ? d.muted_keywords.filter((w) => w !== target) : d.muted_keywords,
      }));
      toast(kind === "blocked" ? `${label} unblocked` : `${label} unmuted`);
    } catch (e) { toast.error("Couldn't update", (e as AppError).message); }
    finally { setBusy(null); }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "blocked", label: `Blocked${data ? ` (${data.blocked.length})` : ""}` },
    { key: "muted", label: `Muted${data ? ` (${data.muted_beings.length})` : ""}` },
    { key: "words", label: `Words${data ? ` (${data.muted_keywords.length})` : ""}` },
  ];
  const people = tab === "blocked" ? data?.blocked : data?.muted_beings;

  return (
    <SettingsPage title="Mute and block" sub="Privacy and safety">
      <div className="border-b border-ab-line"><TabBar label="Mute and block" tabs={tabs} active={tab} onPick={setTab} /></div>
      {error && !data ? <EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={load} />
        : !data ? <RowsSkeleton rows={3} />
        : tab === "words" ? (
          data.muted_keywords.length === 0 ? <EmptyState title="No muted words" body="Mute words and phrases to hide transmissions that contain them." action="Add muted words" href="/settings/privacy#muted-words" /> : (
            <ul>
              {data.muted_keywords.map((w) => (
                <li key={w} className="flex items-center gap-3 border-b border-ab-line px-4 py-3">
                  <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ab-text">{w}</span>
                  <button disabled={busy === w} onClick={() => undo("words", w, `“${w}”`)} className="flex h-8 items-center gap-1 rounded-full border border-ab-line2 px-3.5 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-60"><X className="h-4 w-4" />Unmute</button>
                </li>
              ))}
            </ul>
          )
        ) : !people?.length ? (
          <EmptyState title={tab === "blocked" ? "You haven't blocked anyone" : "You haven't muted anyone"}
            body={tab === "blocked" ? "Blocked beings can't follow you, message you or see your transmissions, and you won't see theirs. Block from a profile's ••• menu." : "Muted beings' transmissions are hidden from your feeds and they won't notify you. They aren't told. Mute from a profile's ••• menu."} />
        ) : (
          <ul>
            {people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 border-b border-ab-line px-4 py-3">
                <Link href={`/profile/${p.handle}`} className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={p} /></Link>
                <Link href={`/profile/${p.handle}`} className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center text-[15px] font-bold text-ab-text"><span className="truncate">{p.display_name}</span>{p.is_demo ? <DemoTag /> : null}</span>
                  <span className="block truncate text-[14px] text-ab-muted">@{p.handle}</span>
                </Link>
                <button disabled={busy === p.id} onClick={() => undo(tab, p.id, `@${p.handle}`)}
                  className={tab === "blocked" ? "h-8 rounded-full bg-ab-danger px-4 text-[14px] font-bold text-white hover:opacity-90 disabled:opacity-60" : "h-8 rounded-full border border-ab-line2 px-4 text-[14px] font-bold text-ab-text hover:bg-ab-text/[0.06] disabled:opacity-60"}>
                  {tab === "blocked" ? "Unblock" : "Unmute"}
                </button>
              </li>
            ))}
          </ul>
        )}
    </SettingsPage>
  );
}
