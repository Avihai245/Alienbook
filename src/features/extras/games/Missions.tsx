"use client";
import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { claimMission, myMissions } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { useAsync, errMessage } from "@/features/extras/shared/api";
import { SignInPrompt, Skeleton } from "@/features/extras/shared/ui";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";

const HOW: Record<string, { label: string; href?: string }> = {
  post_count: { label: "Post a transmission", href: "/feed" },
  reaction_received: { label: "Share something worth resonating with", href: "/feed" },
  login: { label: "Counted when you open Alienbook" },
  follow_count: { label: "Follow beings you resonate with", href: "/explore" },
  invite_count: { label: "Invite someone with your link", href: "/invite" },
};

/** Real missions (public.missions) with server-computed progress; claiming credits the mission's reward. */
export function Missions() {
  const { user, profile, refreshProfile } = useAuth();
  const q = useAsync(() => (user ? myMissions() : Promise.resolve([])), [user?.id]);
  const [busy, setBusy] = useState<string | null>(null);
  if (!user) return <SignInPrompt title="Missions need a being" body="Sign in to track your progress and claim Starseeds for completed missions." next="/games?tab=missions" />;
  if (q.loading && !q.data) return <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>;
  if (q.error) return <EmptyState tone="error" title="Missions didn't load" body={q.error} action="Try again" onAction={q.reload} />;
  const list = q.data ?? [];
  if (!list.length) return <EmptyState title="No missions right now" body="New missions appear here when the team schedules them." />;

  const claim = async (id: string, reward: number) => {
    setBusy(id);
    try {
      const r = await claimMission(id);
      toast(`+${r.reward} ✦ Starseeds`, `Mission complete. Balance ${r.balance.toLocaleString("en-US")} ✦`);
      await refreshProfile();
      q.reload();
    } catch (e) { toast.error("Couldn't claim", errMessage(e)); q.reload(); }
    finally { setBusy(null); void reward; }
  };

  const groups = [["daily", "Daily · resets 00:00 UTC"], ["weekly", "Weekly · resets Monday 00:00 UTC"], ["event", "Events"]] as const;
  return (
    <div>
      <div className="flex items-center justify-between border-b border-ab-line px-5 py-3">
        <p className="text-[14px] text-ab-muted">Your balance</p>
        <p className="text-[17px] font-extrabold tabular-nums text-ab-text">{(profile?.starseeds_balance ?? 0).toLocaleString("en-US")} ✦</p>
      </div>
      {groups.map(([type, label]) => {
        const items = list.filter((m) => m.type === type);
        if (!items.length) return null;
        return (
          <section key={type} aria-label={label}>
            <p className="px-5 pb-1 pt-5 text-[12px] font-bold uppercase tracking-[0.14em] text-ab-ink">{label}</p>
            <ul className="divide-y divide-ab-line">
              {items.map((m) => {
                const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.requirement_value)) * 100));
                const ready = m.progress >= m.requirement_value && !m.claimed;
                const how = HOW[m.requirement_type];
                return (
                  <li key={m.id} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[17px] font-semibold text-ab-text">{m.title}</p>
                        {m.description ? <p className="text-[13px] text-ab-muted">{m.description}</p> : null}
                      </div>
                      <span className="shrink-0 font-mono text-[13px] font-bold text-ab-ink">+{m.reward_starseeds} ✦</span>
                    </div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ab-line" role="progressbar" aria-valuemin={0} aria-valuemax={m.requirement_value} aria-valuenow={m.progress} aria-label={`${m.title} progress`}>
                      <div className="h-full rounded-full bg-ab-accent transition-all" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[13px] text-ab-muted">{m.progress} of {m.requirement_value}{how ? <> · {how.href ? <Link href={how.href} className="font-semibold text-ab-text hover:underline">{how.label}</Link> : how.label}</> : null}</p>
                      {m.claimed ? <span className="flex items-center gap-1 text-[13px] font-bold text-ab-ink"><Check className="h-4 w-4" strokeWidth={2.5} />Claimed</span>
                        : <button onClick={() => claim(m.id, m.reward_starseeds)} disabled={!ready || busy === m.id}
                            className="h-8 rounded-full bg-ab-accent px-4 text-[13px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:cursor-not-allowed disabled:bg-ab-surf2 disabled:text-ab-muted">
                            {busy === m.id ? "Claiming…" : ready ? `Claim ${m.reward_starseeds} ✦` : "In progress"}</button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="px-5 py-6 text-[12px] leading-4 text-ab-muted">Progress is counted by the server from your real activity. Game scores go on the leaderboard and don&apos;t earn Starseeds.</p>
    </div>
  );
}
