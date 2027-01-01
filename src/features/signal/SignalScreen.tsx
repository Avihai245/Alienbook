"use client";
// The Daily Signal. Tap the events from the oldest to the newest, check, and get three tries. What is right stays in its
// place and shows its year. At the end: the years and the sources, a result to share, and how friends did.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Bell, Check, Flame, Share } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { toast } from "@/components/ui/toast";
import { compose } from "@/components/shell/compose-store";
import { useAuth } from "@/features/auth/AuthProvider";
import { useLearning } from "@/features/learn/learning";
import { usePush } from "@/features/messaging/push";
import { ensurePush, getPushPrefs, setPushPrefs } from "@/features/notifications/PhoneNotifications";
import { useInviteUrl } from "@/features/share/invite";
import { siteUrl } from "@/lib/site";
import { SIZE, TRIES, answerOf, finished, grid, mark, msToNext, numberOf, shareText, signalOf, solved } from "./signal";
import { useSignal, type Friend } from "./useSignal";

const pill = "inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[16px] font-bold transition-colors disabled:opacity-40";
const lime = `${pill} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`, line = `${pill} border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`;
/** Small crowds are not news: the number of solvers shows from here on. */
const CROWD = 20;

export function SignalScreen() {
  const s = useSignal();
  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="The Daily Signal" sub={s.day == null ? undefined : `No. ${numberOf(s.day)}`} />
      <div className="mx-auto max-w-[600px] px-4 pt-3">
        {s.day == null ? <div aria-hidden className="ab-skeleton h-[420px] rounded-3xl" /> : finished(s.rows) ? <Result key={s.day} {...s} day={s.day} /> : <Play key={`${s.day}:${s.rows}`} day={s.day} rows={s.rows} add={s.add} />}
      </div>
    </main>
  );
}

function Play({ day, rows, add }: { day: number; rows: string; add: (row: string) => void }) {
  const events = signalOf(day), answer = useMemo(() => answerOf(day), [day]);
  const tries = rows ? rows.split(",") : [];
  const fixed = answer.map((e, i) => (tries.some((r) => r[i] === "1") ? e.id : null));
  const [order, setOrder] = useState<(string | null)[]>(fixed);      // place → event, oldest first
  const free = events.filter((e) => !fixed.includes(e.id)), full = order.every(Boolean);
  const tap = (id: string) => setOrder((o) => {
    const at = o.indexOf(id);
    if (at >= 0) return o.map((x, i) => (i === at ? null : x));
    const gap = o.indexOf(null);
    return gap < 0 ? o : o.map((x, i) => (i === gap ? id : x));
  });
  const left = TRIES - tries.length;
  return (
    <section aria-label="Today's five events">
      <h2 className="font-display text-[28px] font-extrabold leading-[32px] tracking-[-0.02em] text-ab-text">{tries.length ? `${fixed.filter(Boolean).length} of ${SIZE} in place` : "Which came first?"}</h2>
      <p aria-live="polite" className="mt-1 text-[16px] leading-6 text-ab-muted">{tries.length ? "Tap the others again, oldest first." : "Tap the five events from the oldest to the newest."} {left === 1 ? "Last try." : `${left} tries.`}</p>
      <ol aria-label="In their place" className="mt-4 space-y-2 empty:hidden">
        {answer.map((e, i) => (fixed[i] ? (
          <li key={e.id} className="ab-in flex min-h-[64px] items-center gap-3 rounded-2xl bg-ab-accent px-4 py-2.5 text-ab-onaccent">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/15 text-[17px] font-extrabold"><span className="sr-only">Place </span>{i + 1}</span>
            <span className="min-w-0 flex-1 text-[16px] font-semibold leading-[21px]">{e.text}</span><span className="text-[17px] font-extrabold tabular-nums">{e.year}</span>
          </li>
        ) : null))}
      </ol>
      <div className="mt-2 space-y-2">
        {free.map((e) => {
          const at = order.indexOf(e.id);
          return (
            <button key={e.id} type="button" onClick={() => tap(e.id)} aria-pressed={at >= 0} aria-label={`${e.text}${at >= 0 ? `, place ${at + 1}` : ""}`}
              className={`flex min-h-[64px] w-full items-center gap-3 rounded-2xl border px-4 py-2.5 text-left transition-[background-color,border-color,transform] active:scale-[0.985] ${at >= 0 ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 bg-ab-surf hover:border-ab-muted"}`}>
              <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[17px] font-extrabold ${at >= 0 ? "bg-ab-accent text-ab-onaccent" : "border-2 border-dashed border-ab-line2"}`}>{at >= 0 ? at + 1 : ""}</span>
              <span className="min-w-0 flex-1 text-[16px] font-semibold leading-[21px] text-ab-text">{e.text}</span>
            </button>
          );
        })}
      </div>
      <button type="button" disabled={!full} onClick={() => { add(mark(order as string[], answer)); window.scrollTo({ top: 0 }); }} className={`${lime} mt-4 w-full`}>Check the order</button>
      <p className="mt-3 text-center text-[14px] text-ab-muted">1 is the oldest, 5 is the newest.</p>
    </section>
  );
}

function Result({ day, rows, board, ready, guestStreak }: { day: number; rows: string; board: ReturnType<typeof useSignal>["board"]; ready: boolean; guestStreak: number }) {
  const { user } = useAuth(), learning = useLearning(), answer = useMemo(() => answerOf(day), [day]);
  const ok = solved(rows), n = rows.split(",").length, last = rows.split(",")[n - 1];
  const streak = user ? learning.streak : guestStreak;
  const { url, prepare } = useInviteUrl(`${siteUrl()}/signal`);
  const text = shareText(day, rows);
  const share = async () => {
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) { await navigator.share({ text: `${text}\n${url}` }).catch(() => undefined); return; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Result copied", "Paste it anywhere. It gives nothing away."); } catch { toast.error("Couldn't copy"); }
  };
  return (
    <section aria-label="Your result" className="ab-in">
      <div className="rounded-3xl border border-white/15 bg-black px-5 py-7 text-center text-white">
        <h2 className="font-display text-[32px] font-extrabold leading-9 tracking-[-0.02em]">{ok ? (n === 1 ? "First try!" : n === 2 ? "Solved in two" : "Got it") : "Not this time"}</h2>
        <p aria-hidden className="mt-4 whitespace-pre text-[28px] leading-[38px] tracking-[0.12em]">{grid(rows)}</p>
        <p className="mt-4 flex items-center justify-center gap-4 text-[15px] font-semibold text-white/80">
          {streak > 0 ? <span className="flex items-center gap-1.5"><Flame className="h-5 w-5 text-orange-500" aria-hidden />{streak} {streak === 1 ? "day" : "days"} in a row</span> : null}
          <Countdown />
        </p>
        {board && board.solved >= CROWD ? <p className="mt-2 text-[15px] text-white/80">{board.solved.toLocaleString("en-US")} people solved it today</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <button type="button" onPointerDown={prepare} onFocus={prepare} onClick={() => void share()} className={lime}><Share className="h-5 w-5" strokeWidth={2.2} />Share result</button>
          {user ? <button type="button" onClick={() => compose.open({ text: `${text}\n${siteUrl()}/signal` })} className={`${pill} border border-white/30 text-white hover:bg-white/10`}>Post it here</button> : null}
        </div>
      </div>

      {ready ? user ? <Remind /> : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ab-line2 p-4">
          <p className="min-w-0 flex-1 basis-[240px] text-[16px] leading-[22px] text-ab-text"><b>Keep your streak.</b> A free account saves it and shows how your friends did.</p>
          <Link href="/auth?next=/signal" className={lime}>Join free</Link>
        </div>
      ) : null}

      {user && board ? <Friends friends={board.friends} /> : null}

      <h3 className="mt-7 text-[20px] font-extrabold text-ab-text">What really happened, in order</h3>
      <ol className="mt-3 divide-y divide-ab-line">
        {answer.map((e, i) => {
          const inner = (
            <><span className="w-12 shrink-0 text-[17px] font-extrabold tabular-nums text-ab-text">{e.year}</span>
              <span className="min-w-0 flex-1 text-[16px] leading-[22px] text-ab-text">{e.text}</span>
              {last[i] === "1" || rows.split(",").some((r) => r[i] === "1") ? <><Check className="h-5 w-5 shrink-0 text-ab-ink" strokeWidth={3} aria-hidden /><span className="sr-only">You had it</span></> : null}
              <ArrowRight className="h-4 w-4 shrink-0 text-ab-muted" aria-hidden /></>
          ), cls = "flex min-h-[56px] items-center gap-3 py-3 hover:bg-ab-text/[0.03]";
          return <li key={e.id}>{e.known ? <a href={e.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a> : <Link href={e.href} className={cls}>{inner}</Link>}</li>;
        })}
      </ol>
      <p className="mt-4 text-[14px] leading-5 text-ab-muted">The list says when something was reported or done, not that every report was proven. Open one to read what is known.</p>
      <Link href="/feed" className={`${line} mt-5 w-full`}>See what&apos;s new on Alienbook</Link>
    </section>
  );
}

function Countdown() {
  const [ms, setMs] = useState<number | null>(null);
  useEffect(() => { const f = () => setMs(msToNext()); f(); const t = setInterval(f, 30_000); return () => clearInterval(t); }, []);
  if (ms == null) return null;
  const m = Math.ceil(ms / 60_000);
  return <span>Next one in {m >= 60 ? `${Math.floor(m / 60)}h ` : ""}{m % 60}m</span>;
}

/** Asked once the day's Signal is done, and only while there is something to turn on. */
function Remind() {
  const push = usePush(), [asked, setAsked] = useState<boolean | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; void getPushPrefs().then((p) => on && setAsked(p ? p.daily : null)); return () => { on = false; }; }, []);
  if (push.state === "hidden" || push.state === "denied" || asked === null || (asked && push.state === "on")) return null;
  const turnOn = async () => {
    setBusy(true);
    try { if (await ensurePush(push)) { const p = await setPushPrefs({ daily: true }); setAsked(true); toast("See you tomorrow", `One reminder a day, around ${p.hour % 12 || 12} ${p.hour < 12 ? "AM" : "PM"}. Change it in Settings.`); } }
    catch (e) { toast.error("Couldn't turn on the reminder", (e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ab-line2 p-4">
      <p className="min-w-0 flex-1 basis-[240px] text-[16px] leading-[22px] text-ab-text"><b>A new one every day.</b> Miss one day a week and your streak still stands.</p>
      <button type="button" disabled={busy} onClick={() => void turnOn()} className={lime}><Bell className="h-5 w-5" strokeWidth={2.2} />Remind me</button>
    </div>
  );
}

function Friends({ friends }: { friends: Friend[] }) {
  return (
    <section aria-labelledby="friends-h" className="mt-7">
      <h3 id="friends-h" className="text-[20px] font-extrabold text-ab-text">People you follow</h3>
      {friends.length ? (
        <ul className="mt-2">
          {friends.map((f) => (
            <li key={f.being.handle}><Link href={`/profile/${f.being.handle}`} className="flex min-h-[56px] items-center gap-3 py-1.5 hover:bg-ab-text/[0.03]">
              <span className="h-10 w-10 shrink-0"><BeingAvatar being={f.being} /></span>
              <span dir="auto" className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ab-text">{f.being.display_name ?? f.being.handle}</span>
              <span className="text-[16px] font-bold tabular-nums text-ab-text">{f.solved ? `${f.tries} of ${TRIES}` : "Missed"}</span>
            </Link></li>
          ))}
        </ul>
      ) : <p className="mt-1 text-[16px] leading-6 text-ab-muted">Nobody you follow has played today. Your followers can see your result here. <Link href="/invite" className="font-bold text-ab-text hover:underline">Invite a friend</Link></p>}
    </section>
  );
}
