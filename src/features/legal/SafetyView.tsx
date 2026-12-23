"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldAlert, Bomb, UserX, Eye, Newspaper, Clapperboard, ChevronRight, Flag, Scale, ShieldCheck, FileText } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { ScreenHeader, RowsSkeleton } from "@/features/discovery/ui";
import { REPORT_REASONS } from "@/features/safety/ReportDialog";
import { myAppeals, myReports, type MyAppeal, type MyReport } from "@/features/discovery/api";
import { formatRelative } from "@/lib/format";
import { toAppError, type AppError } from "@/lib/errors";

// Rules from the design (S:5093), unchanged wording.
const RULES = [
  [ShieldAlert, "No threats or calls to violence", "Threatening to hurt or kill someone, or urging others to, is removed and can lead to suspension."],
  [Bomb, "No terrorism", "Instructions, recruitment, support or praise for attacks and terrorist groups are removed."],
  [UserX, "No glorifying attackers", "Praising shooters, bombers or killers is not allowed."],
  [Eye, "No graphic real violence", "Footage of real killings, executions or torture is not allowed."],
  [Newspaper, "News and education are fine", "Reporting, history, research and condemnation of violence are allowed."],
  [Clapperboard, "Fiction and games are fine", "Clearly fictional violence, such as a game or a story, is allowed."],
] as const;

// How moderation actually works on the server (reports → auto-hide threshold → human review → appeal).
const STEPS = [
  ["Anyone can report", "Every transmission, reply, profile, message and community has a Report option. Serious categories such as violence, child safety and self-harm are reviewed first."],
  ["Hidden while we look", "When several different beings report the same transmission, it is hidden for everyone except its author until a moderator reviews it."],
  ["A person decides", "Moderators restore, remove or limit content and can suspend accounts. Every staff action is written to an append-only audit log."],
  ["You can appeal", "If we act on your content or account, you can ask for a review. A person reads every appeal and you see the outcome here."],
];

const STATUS: Record<MyReport["status"], { label: string; cls: string }> = {
  open: { label: "Received", cls: "bg-ab-text/[0.08] text-ab-text" },
  reviewing: { label: "In review", cls: "bg-[var(--ab-info)]/15 text-[var(--ab-info)]" },
  resolved: { label: "Action taken", cls: "bg-ab-accent/20 text-ab-ink" },
  dismissed: { label: "No violation found", cls: "bg-ab-text/[0.08] text-ab-muted" },
};
const APPEAL: Record<MyAppeal["status"], { label: string; cls: string }> = {
  open: { label: "Waiting for review", cls: "bg-ab-text/[0.08] text-ab-text" },
  upheld: { label: "Decision upheld", cls: "bg-ab-danger/15 text-ab-danger" },
  overturned: { label: "Decision reversed", cls: "bg-ab-accent/20 text-ab-ink" },
};
const TARGET: Record<string, string> = { transmission: "Transmission", comment: "Reply", profile: "Profile", message: "Message", community: "Community", channel: "Channel" };

export function SafetyView() {
  const { user, isStaff, loading } = useAuth();
  const [reports, setReports] = useState<MyReport[] | null>(null);
  const [appeals, setAppeals] = useState<MyAppeal[] | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  useEffect(() => {
    if (!user) return;
    myReports().then(setReports).catch((e) => { setReports([]); setError(toAppError(e)); });
    myAppeals().then(setAppeals).catch(() => setAppeals([]));
  }, [user]);

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Safety" sub="How Alienbook keeps the network safe." back />
      <div className="space-y-8 p-4">
        <section aria-labelledby="rules-h">
          <h2 id="rules-h" className="text-[22px] font-extrabold text-ab-text">Community rules</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {RULES.map(([I, t, b]) => (
              <div key={t} className="flex gap-3 rounded-2xl border border-ab-line bg-ab-surf p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent/15 text-ab-ink"><I className="h-5 w-5" strokeWidth={2} /></span>
                <div><p className="text-[15px] font-bold text-ab-text">{t}</p><p className="mt-0.5 text-[13px] leading-[18px] text-ab-muted">{b}</p></div>
              </div>
            ))}
          </div>
          <Link href="/legal/community-guidelines" className="mt-3 inline-flex items-center gap-1 text-[15px] font-bold text-ab-ink hover:underline">Read the full Community Guidelines<ChevronRight className="h-4 w-4" /></Link>
        </section>

        <section aria-labelledby="how-h">
          <h2 id="how-h" className="text-[22px] font-extrabold text-ab-text">How it works</h2>
          <ol className="mt-3 space-y-2">
            {STEPS.map(([t, b], i) => (
              <li key={t} className="flex gap-3 rounded-2xl border border-ab-line p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ab-accent text-[14px] font-extrabold text-ab-onaccent">{i + 1}</span>
                <div><p className="text-[15px] font-bold text-ab-text">{t}</p><p className="text-[13px] leading-[18px] text-ab-muted">{b}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="appeal-h">
          <h2 id="appeal-h" className="text-[22px] font-extrabold text-ab-text">Appeal a decision</h2>
          <p className="mt-1 text-[14px] text-ab-muted">If something of yours was hidden or removed by mistake, tell us what happened. For a transmission, use “Request a review” on the notice shown on it. For your account, start here.</p>
          {user ? (
            <Link href="/safety/appeal?type=profile" className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"><Scale className="h-4 w-4" />Appeal an action on my account</Link>
          ) : !loading ? (
            <Link href="/auth?next=/safety" className="mt-3 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Sign in to appeal</Link>
          ) : null}
        </section>

        {user ? (
          <>
            <section aria-labelledby="reports-h">
              <h2 id="reports-h" className="text-[22px] font-extrabold text-ab-text">Your reports</h2>
              <p className="mt-1 text-[14px] text-ab-muted">Reports are confidential: the being you report is never told who reported them.</p>
              <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line">
                {reports === null ? <RowsSkeleton rows={2} /> : error ? <p className="px-4 py-6 text-[15px] text-ab-danger">{error.message}</p> : reports.length === 0 ? (
                  <p className="flex items-center gap-3 px-4 py-6 text-[15px] text-ab-muted"><Flag className="h-5 w-5 shrink-0" />You haven&apos;t reported anything. Use the ••• menu on a transmission or profile to report it.</p>
                ) : (
                  <ul>
                    {reports.map((r) => {
                      const reason = REPORT_REASONS.find((x) => x.key === r.reason)?.label ?? r.reason;
                      const href = r.target_type === "transmission" || r.target_type === "comment" ? `/post/${r.target_id}` : null;
                      const body = (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[15px] font-bold text-ab-text">{reason}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                          </div>
                          <p className="mt-0.5 text-[13px] text-ab-muted">{TARGET[r.target_type] ?? r.target_type} · reported {formatRelative(r.created_at)}{r.resolved_at ? ` · closed ${formatRelative(r.resolved_at)}` : ""}</p>
                          {r.details ? <p className="mt-1 line-clamp-2 text-[14px] text-ab-text2">“{r.details}”</p> : null}
                        </>
                      );
                      return (
                        <li key={r.id} className="border-b border-ab-line last:border-0">
                          {href ? <Link href={href} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.03]"><div className="min-w-0 flex-1">{body}</div><ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" /></Link> : <div className="px-4 py-3">{body}</div>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>

            <section aria-labelledby="appeals-h">
              <h2 id="appeals-h" className="text-[22px] font-extrabold text-ab-text">Your appeals</h2>
              <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line">
                {appeals === null ? <RowsSkeleton rows={1} /> : appeals.length === 0 ? <p className="px-4 py-6 text-[15px] text-ab-muted">No appeals.</p> : (
                  <ul>
                    {appeals.map((a) => (
                      <li key={a.id} className="border-b border-ab-line px-4 py-3 last:border-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[15px] font-bold text-ab-text">{a.target_type === "profile" ? "Your account" : "Your transmission"}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${APPEAL[a.status].cls}`}>{APPEAL[a.status].label}</span>
                        </div>
                        <p className="mt-1 line-clamp-3 whitespace-pre-line text-[14px] text-ab-text2">{a.message}</p>
                        {a.decision_note ? <p className="mt-1 text-[14px] text-ab-text"><span className="font-semibold">Reviewer: </span>{a.decision_note}</p> : null}
                        <p className="mt-1 text-[13px] text-ab-muted">Sent {formatRelative(a.created_at)}{a.decided_at ? ` · decided ${formatRelative(a.decided_at)}` : ""}{a.target_type === "transmission" ? <> · <Link href={`/post/${a.target_id}`} className="text-ab-ink hover:underline">View transmission</Link></> : null}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>
        ) : null}

        <section aria-labelledby="tools-h" className="space-y-2">
          <h2 id="tools-h" className="text-[22px] font-extrabold text-ab-text">Your safety tools</h2>
          {[
            ["/settings/privacy", ShieldCheck, "Privacy and safety settings", "Protect your account, limit replies, mentions and messages, mute words"],
            ["/settings/blocked", UserX, "Blocked and muted", "Review and undo blocks and mutes"],
            ["/legal/minors", FileText, "Minimum age (16+)", "How we handle accounts of younger people"],
          ].map(([href, I, t, b]) => {
            const Icon = I as typeof ShieldCheck;
            return (
              <Link key={href as string} href={href as string} className="flex items-center gap-3 rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]">
                <Icon className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={2} />
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-ab-text">{t as string}</span><span className="block text-[13px] text-ab-muted">{b as string}</span></span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ab-muted" />
              </Link>
            );
          })}
          {isStaff ? <Link href="/admin" className="flex items-center gap-3 rounded-2xl border border-ab-accent/40 bg-ab-accent/[0.06] p-4 text-[15px] font-bold text-ab-text"><ShieldCheck className="h-5 w-5 text-ab-ink" />Open the moderation console<ChevronRight className="ml-auto h-5 w-5 text-ab-muted" /></Link> : null}
        </section>
      </div>
    </main>
  );
}
