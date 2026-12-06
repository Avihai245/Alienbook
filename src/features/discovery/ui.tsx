"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowLeft, Bot } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { emitFollowChanged, onFollowChanged } from "@/features/posts/events";
import { followUser, unfollowUser } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import type { Profile } from "@/lib/types";
import { myFollowStates, type FollowState } from "./api";

/** Sticky screen header from the design (`min-h-[53px] … bg-ab-bg/80 backdrop-blur-xl`), optional back + action. */
export function ScreenHeader({ title, sub, back, action, border = true }: { title: string; sub?: ReactNode; back?: boolean; action?: ReactNode; border?: boolean }) {
  const router = useRouter();
  return (
    <div className={`sticky top-[53px] z-20 flex min-h-[53px] items-center justify-between gap-3 bg-ab-bg/80 px-4 py-2 backdrop-blur-xl md:top-0 ${border ? "border-b border-ab-line" : ""}`}>
      <div className="flex min-w-0 items-center gap-3">
        {back ? (
          <button onClick={() => (window.history.length > 1 ? router.back() : router.push("/feed"))} aria-label="Back" className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.08]">
            <ArrowLeft className="h-5 w-5" strokeWidth={2} />
          </button>
        ) : null}
        <div className="min-w-0">
          <h1 className="truncate text-[20px] font-bold leading-6 text-ab-text">{title}</h1>
          {sub ? <p className="truncate text-[13px] leading-4 text-ab-muted">{sub}</p> : null}
        </div>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-1">{action}</div> : null}
    </div>
  );
}

export function DemoTag({ long }: { long?: boolean }) {
  return (
    <span title="Guide profile run by Alienbook, not a real person" className="ml-1 inline-flex shrink-0 items-center gap-0.5 rounded bg-ab-text/[0.08] px-1 text-[11px] font-bold text-ab-muted">
      {long ? <Bot className="h-3 w-3" /> : null}Guide
    </span>
  );
}

/** The feed's tab button (`tabBtn`): bold + lime underline when active. */
export function TabBar<T extends string>({ tabs, active, onPick, label }: { tabs: { key: T; label: string }[]; active: T; onPick: (k: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="ab-noscroll flex overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={active === t.key} onClick={() => onPick(t.key)}
          className={`relative flex h-[53px] min-w-[72px] flex-1 shrink-0 items-center justify-center px-3 text-[15px] transition-colors hover:bg-ab-text/[0.06] ${active === t.key ? "font-bold text-ab-text" : "font-medium text-ab-muted"}`}>
          {t.label}
          {active === t.key ? <span className="absolute bottom-0 left-1/2 h-1 w-14 -translate-x-1/2 rounded-full bg-ab-accent" /> : null}
        </button>
      ))}
    </div>
  );
}

/** Loads the viewer's real follow state for a list of beings, kept in sync with follow events. */
export function useFollowStates(ids: string[]) {
  const { user } = useAuth();
  const [states, setStates] = useState<Record<string, FollowState>>({});
  const key = ids.join(",");
  useEffect(() => {
    if (!user || !ids.length) return;
    let on = true;
    myFollowStates(user.id, ids).then((s) => on && setStates((prev) => ({ ...prev, ...s }))).catch(() => undefined);
    return () => { on = false; };
  }, [user, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => onFollowChanged(({ userId, state }) => setStates((s) => ({ ...s, [userId]: state }))), []);
  return states;
}

export function FollowButton({ being, state, size = "md" }: { being: Pick<Profile, "id" | "handle">; state: FollowState | undefined; size?: "sm" | "md" }) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  if (user?.id === being.id) return null;
  const s = state ?? "none";
  const on = s !== "none";
  const toggle = async () => {
    if (!user) { router.push("/auth?next=" + encodeURIComponent(location.pathname + location.search)); return; }
    setBusy(true);
    try {
      if (on) { await unfollowUser(being.id); emitFollowChanged(being.id, "none"); }
      else {
        const r = await followUser(being.id); emitFollowChanged(being.id, r.state);
        toast(r.state === "requested" ? `Request sent to @${being.handle}` : `Following @${being.handle}`);
      }
    } catch (e) { toast.error("Couldn't update follow", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const h = size === "sm" ? "h-8 text-[14px]" : "h-9 text-[15px]";
  return (
    <button onClick={toggle} disabled={busy} aria-pressed={on}
      className={on
        ? `group/f ${h} min-w-[96px] shrink-0 rounded-full border border-ab-line2 px-4 font-bold text-ab-text transition-colors hover:border-ab-danger/25 hover:bg-ab-danger/10 hover:text-ab-danger disabled:opacity-60`
        : `${h} shrink-0 rounded-full bg-ab-text px-4 font-bold text-ab-bg transition-colors hover:bg-ab-text/85 disabled:opacity-60`}>
      {s === "following" ? <><span className="group-hover/f:hidden">Following</span><span className="hidden group-hover/f:inline">Unfollow</span></>
        : s === "requested" ? <><span className="group-hover/f:hidden">Requested</span><span className="hidden group-hover/f:inline">Cancel</span></> : "Follow"}
    </button>
  );
}

/** Person row (design /follow and /explore People): 44px avatar, name, @handle, bio, follow pill. */
export function BeingRow({ being, state, right }: { being: Profile; state?: FollowState; right?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
      <Link href={`/profile/${being.handle}`} className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-ab-surf2" aria-hidden tabIndex={-1}><BeingAvatar being={being} /></Link>
      <Link href={`/profile/${being.handle}`} className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1 text-[15px] font-bold leading-5 text-ab-text hover:underline"><span className="truncate">{being.display_name}</span>{being.is_demo ? <DemoTag /> : null}</span>
        <span className="block truncate text-[15px] leading-5 text-ab-muted">@{being.handle}</span>
        {being.bio ? <span className="mt-1 line-clamp-2 block text-[15px] leading-5 text-ab-text">{being.bio}</span> : null}
      </Link>
      {right ?? <FollowButton being={being} state={state} />}
    </div>
  );
}

export function RowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex gap-3 border-b border-ab-line px-4 py-3">
          <div className="ab-skeleton h-11 w-11 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2 pt-1"><div className="ab-skeleton h-3.5 w-1/3 rounded" /><div className="ab-skeleton h-3.5 w-1/4 rounded" /></div>
        </div>
      ))}
    </div>
  );
}

export const eyebrow = "text-[13px] font-bold uppercase tracking-[0.14em] text-ab-ink";
export const h2cls = "mt-1.5 text-[30px] font-extrabold leading-[1.05] tracking-[-0.025em] text-ab-text sm:text-[38px]";
