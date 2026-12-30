"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AudioLines, BookOpen, BrainCircuit, Check, Feather, MessageCircle, Heart, Waves, MessageSquare, UserPlus, Info } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { getFrequency, type Frequency } from "@/lib/api-extra";
import { LEVELS, levelFor } from "@/features/karma/levels";
import { toAppError, type AppError } from "@/lib/errors";
import { PageHero } from "@/components/ui/PageHero";
import { ScreenHeader } from "./ui";

// The real server weights (private.frequency_karma, record_learning and log_practice).
const LEARN_ACTIONS = [
  { label: "Read a story, record or lesson to the end", pts: "+3", icon: BookOpen },
  { label: "Listen for 3 minutes, once a day", pts: "+3", icon: AudioLines },
  { label: "Play a brain game, once a day", pts: "+3", icon: BrainCircuit },
  { label: "Finish an optional self-check", pts: "+1", icon: Check },
];
const ACTIONS = [
  { label: "Publish a post", pts: "+4", icon: Feather },
  { label: "Reply in a conversation", pts: "+2", icon: MessageCircle },
  { label: "Like, react or repost", pts: "+1", icon: Heart },
  { label: "Get a like, a reaction or a repost", pts: "+0.5", icon: Waves },
  { label: "Get a reply from someone", pts: "+1", icon: MessageSquare },
  { label: "Gain a follower", pts: "+2", icon: UserPlus },
];
const STATE = {
  balanced: { label: "Balanced", color: "#d3f82b", line: "Your energy flows in balance." },
  giving: { label: "Giving", color: "#7ec8e3", line: "You give more than you take. The field is listening." },
  taking: { label: "Taking", color: "#e8c547", line: "You've received much. Release energy to keep the current flowing." },
};
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** /karma — Frequency (design M:2104-2171) on the server's karma aggregate (get_frequency). */
export function KarmaView() {
  const { user, loading: authLoading } = useAuth();
  const [k, setK] = useState<Frequency | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [loading, setLoading] = useState(true);
  const load = () => {
    setLoading(true); setError(null);
    getFrequency().then((f) => setK(f)).catch((e) => setError(toAppError(e))).finally(() => setLoading(false));
  };
  useEffect(() => { if (authLoading) return; if (user) load(); else { setK(null); setLoading(false); } }, [authLoading, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const guest = !authLoading && !user;
  const lv = levelFor(k?.karma ?? 0);
  const cur = lv.level;
  const flow = k ? Math.min(999, Math.round(((k.received_points + 1) / (k.given_points + 1)) * 100)) : 100;
  const state = STATE[flow > 120 ? "taking" : flow < 80 ? "giving" : "balanced"];
  const pending = authLoading || (user && loading && !k);

  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Karma" border={false} />
      {error && !k ? <div className="border-t border-ab-line"><EmptyState tone="error" title="The signal dropped" body={error.message} action="Try again" onAction={load} /></div> : (
        <>
          <PageHero as="h2" art="karma" tone="#FFB01F" title="You rise by what you give.">Share, answer and support others. More karma helps your posts reach further.</PageHero>
          <section className="relative overflow-hidden border-y border-ab-line px-6 pb-8 pt-8" aria-busy={!!pending}>
            <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl" style={{ background: cur.color, boxShadow: `0 0 12px ${cur.color}` }} />
            <div className="relative flex items-center gap-6">
              <div className="relative h-[124px] w-[124px] shrink-0 rounded-full p-[3px]" role="img" aria-label={guest ? "Frequency ladder starts at 3D" : `${cur.dim} ${cur.name}, ${lv.pct}% of the way to the next level`}
                style={{ background: pending ? "var(--ab-line)" : `conic-gradient(${cur.color} ${(guest ? 0 : lv.pct) * 3.6}deg, var(--ab-line) 0deg)` }}>
                <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-ab-bg">
                  <span className="text-[32px] font-extrabold leading-none tracking-[-0.03em] text-ab-text">{pending ? "…" : cur.dim}</span>
                  <span className="mt-1 text-[12px] font-medium tabular-nums text-ab-muted">{cur.hz} Hz</span>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-ab-muted">{guest ? "Everyone starts here" : "Your level"}</p>
                <p className="mt-1 text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">{pending ? <span className="ab-skeleton inline-block h-8 w-40 rounded" /> : cur.name}</p>
                <p className="mt-1 text-[15px] leading-5 text-ab-muted">{cur.line}</p>
              </div>
            </div>
            {guest ? (
              <Link href="/auth?next=/karma" className="relative mt-6 inline-flex h-10 items-center rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent">Sign in to track your karma</Link>
            ) : (
              <div className="relative mt-8">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <p className="text-[15px] text-ab-text"><span className="text-[24px] font-extrabold tabular-nums">{k ? fmt(k.karma) : "—"}</span> <span className="text-ab-muted">karma</span></p>
                  <p className="text-[13px] text-ab-muted">{!k ? "" : lv.next ? `${fmt(lv.toNext)} karma to ${lv.next.dim} · ${lv.next.name}` : "You have reached Source frequency"}</p>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ab-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={k ? lv.pct : 0} aria-label="Progress to the next level">
                  <div className="h-full rounded-full transition-all duration-700" style={{ width: `${k ? lv.pct : 0}%`, background: cur.color }} />
                </div>
              </div>
            )}
          </section>

          {k ? (
            <>
              <section className="grid grid-cols-2 border-b border-ab-line sm:grid-cols-4" aria-label="Your activity">
                {[["Posts", k.posts], ["Replies", k.replies], ["Likes given", k.given], ["Followers", k.followers]].map(([l, v], i) => (
                  <div key={l as string} className={`border-ab-line px-4 py-4 ${i % 2 === 0 ? "border-r" : "sm:border-r"} ${i < 2 ? "border-b sm:border-b-0" : ""} last:border-r-0`}>
                    <p className="text-[20px] font-extrabold tabular-nums text-ab-text">{fmt(v as number)}</p><p className="text-[13px] text-ab-muted">{l}</p>
                  </div>
                ))}
              </section>
              <section className="border-b border-ab-line px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-x-4">
                  <h2 className="text-[20px] font-extrabold text-ab-text">Give and take</h2>
                  <span className="text-[15px] font-bold" style={{ color: state.color }}>{state.label} · {flow}%</span>
                </div>
                <p className="mt-1 text-[15px] text-ab-muted">{state.line}</p>
                <div className="mt-4 space-y-3">
                  {[
                    { label: "Given", value: k.given_points, detail: `Posts ×4 · replies ×2 · likes ×1 · learned (${fmt(k.learned ?? 0)})` },
                    { label: "Received", value: k.received_points, detail: `Likes ×0.5 (${fmt(k.received)}) · replies ×1 (${fmt(k.replies_received)}) · followers ×2 (${fmt(k.followers)})` },
                  ].map((b) => (
                    <div key={b.label} className="flex items-center justify-between gap-4"><div className="min-w-0"><p className="text-[15px] font-semibold text-ab-text">{b.label}</p><p className="text-[13px] text-ab-muted">{b.detail}</p></div><p className="text-[17px] font-bold tabular-nums text-ab-text">{fmt(b.value)}</p></div>
                  ))}
                </div>
              </section>
            </>
          ) : null}

          <section className="border-b border-ab-line">
            <h2 className="px-4 pb-1 pt-4 text-[20px] font-extrabold text-ab-text">Seven levels</h2>
            <p className="px-4 pb-3 text-[15px] text-ab-muted">Your level shows on your profile. It reflects what you give and receive on Alienbook.</p>
            <ol>
              {LEVELS.map((L, i) => {
                const reached = !!k && i <= lv.index, current = !!k && i === lv.index;
                return (
                  <li key={L.key} aria-current={current ? "step" : undefined} className={`flex items-center gap-4 px-4 py-3.5 ${current ? "bg-ab-text/[0.04]" : ""}`}>
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 text-[14px] font-extrabold"
                      style={{ borderColor: L.color, background: reached || guest ? L.color : "transparent", color: reached || guest ? "#101014" : "var(--ab-text)" }}>{L.dim}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold text-ab-text">{L.name} <span className="font-normal text-ab-muted">· {L.hz} Hz</span></p>
                      <p className="text-[14px] leading-[18px] text-ab-muted">{L.line}</p>
                    </div>
                    {current ? <span className="rounded-full bg-ab-text px-2.5 py-0.5 text-[12px] font-bold text-ab-bg">You</span> : null}
                    <span className="w-14 text-right text-[13px] tabular-nums text-ab-muted">{L.min.toLocaleString("en-US")}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section>
            <h2 className="px-4 pb-2 pt-4 text-[20px] font-extrabold text-ab-text">How you earn it</h2>
            <p className="px-4 text-[15px] text-ab-muted">Learning and practice count for up to 30 a day. Everything else counts as it happens.</p>
            <ul>
              {[...LEARN_ACTIONS, ...ACTIONS].map((a) => (
                <li key={a.label} className="flex items-center gap-4 px-4 py-3"><a.icon className="h-5 w-5 shrink-0 text-ab-muted" strokeWidth={1.75} /><span className="flex-1 text-[15px] text-ab-text">{a.label}</span><span className="text-[15px] font-bold tabular-nums text-ab-ink">{a.pts}</span></li>
              ))}
            </ul>
            <p className="mx-4 mb-8 mt-2 flex gap-2 rounded-xl border border-ab-line px-3 py-2.5 text-[13px] leading-[18px] text-ab-muted">
              <Info className="mt-px h-4 w-4 shrink-0 text-ab-ink" />
              <span>Karma is counted on the server from real activity only. Deleted posts stop counting, bookmarks and dissonance never count, and reactions to your own posts never count as received.</span>
            </p>
          </section>
        </>
      )}
    </main>
  );
}
