"use client";
import { authHref } from "@/features/auth/links";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { votePoll } from "@/lib/api";
import { useAuth } from "@/features/auth/AuthProvider";
import { toast } from "@/components/ui/toast";
import { timeUntil } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import type { Poll, Post } from "@/lib/types";

export function PollView({ post, onChange }: { post: Post; onChange: (p: Poll) => void }) {
  const poll = post.poll!;
  const { user } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const revealed = poll.closed || !!poll.my_option || post.author_id === user?.id;
  const vote = async (optionId: string) => {
    if (!user) { router.push(authHref()); return; }
    if (revealed || busy) return;
    setBusy(true);
    try { const p = await votePoll(poll.id, optionId); if (p) onChange(p); }
    catch (e) { toast.error("Couldn't vote", (e as AppError).message); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-3 space-y-2" role="group" aria-label="Poll">
      {poll.options.map((o) => {
        const pct = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
        const mine = poll.my_option === o.id;
        return (
          <button key={o.id} onClick={() => vote(o.id)} disabled={revealed || busy}
            className="relative flex h-9 w-full items-center overflow-hidden rounded-md text-left text-[15px] transition-colors enabled:justify-center enabled:border enabled:border-ab-accent enabled:font-bold enabled:text-ab-ink enabled:hover:bg-ab-accent/10 disabled:cursor-default">
            {revealed ? <span className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${pct}%`, background: mine ? "color-mix(in oklab, var(--ab-accent) 45%, transparent)" : "var(--ab-surf2)" }} /> : null}
            <span className="relative flex w-full items-center justify-between gap-2 px-3">
              <span className="flex items-center gap-1.5 truncate text-ab-text">{o.label}{mine ? <CircleCheck className="h-4 w-4 text-ab-ink" strokeWidth={2} /> : null}</span>
              {revealed ? <span className="shrink-0 tabular-nums text-ab-text">{pct}%</span> : null}
            </span>
          </button>
        );
      })}
      <p className="text-[15px] text-ab-muted">{poll.total.toLocaleString()} {poll.total === 1 ? "vote" : "votes"} · <span suppressHydrationWarning>{poll.closed ? "Final results" : poll.closes_at ? `Ends ${timeUntil(poll.closes_at)}` : "Open"}</span></p>
    </div>
  );
}
