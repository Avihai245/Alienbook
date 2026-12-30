"use client";
// The Truth Census: one question at a time. Answering shows what a published poll found and, once enough members have
// answered, what Alienbook members say. A guest's answers stay in the browser until they sign in and choose to add them.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleCheck, ExternalLink, Lock, MessageCircle } from "lucide-react";
import { compose } from "@/components/shell/compose-store";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth/AuthProvider";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import type { AppError } from "@/lib/errors";
import { answerCensus, forgetCensus, getCensus, type CensusResults } from "./api";
import { QUESTIONS, cleanAnswers, firstOpen, type Answers, type Question } from "./questions";

const KEY = "ab-census";
const readLocal = (): Answers => { try { return cleanAnswers(JSON.parse(localStorage.getItem(KEY) ?? "null")); } catch { return {}; } };
const writeLocal = (a: Answers | null) => { try { if (a && Object.keys(a).length) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY); } catch { /* storage is off */ } };

const pill = "inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-bold transition-colors disabled:opacity-50";
const solid = `${pill} bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover`;
const outline = `${pill} border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`;

function Bars({ q, percent, mine }: { q: Question; percent: Record<string, number>; mine?: string }) {
  return (
    <ul className="mt-2 space-y-1.5">
      {q.choices.filter((c) => percent[c.id] !== undefined).map((c) => (
        <li key={c.id} className="relative flex min-h-9 items-center justify-between gap-3 overflow-hidden rounded-md px-3 py-1.5 text-[15px] leading-5 text-ab-text">
          <span aria-hidden className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${percent[c.id]}%`, background: c.id === mine ? "color-mix(in oklab, var(--ab-accent) 45%, transparent)" : "var(--ab-surf2)" }} />
          <span className="relative">{c.label}</span>
          <span className="relative shrink-0 tabular-nums">{percent[c.id]}%</span>
        </li>
      ))}
    </ul>
  );
}

function Findings({ q, mine, results }: { q: Question; mine: string; results: CensusResults | null }) {
  const ours = results?.questions[q.id];
  return (
    <div className="mt-6 space-y-6" aria-live="polite">
      {q.poll ? (
        <section aria-label="Published poll">
          <h3 className="text-[15px] font-extrabold text-ab-text">What a published poll found</h3>
          <p className="mt-1 text-[15px] leading-[22px] text-ab-text2">{q.poll.finding}</p>
          <Bars q={q} percent={q.poll.percent} mine={mine} />
          <a href={q.poll.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-ab-muted hover:text-ab-text hover:underline">{q.poll.by}<ExternalLink className="h-3.5 w-3.5" aria-label="(opens in a new tab)" /></a>
        </section>
      ) : <p className="text-[15px] leading-[22px] text-ab-text2">We found no reliable public poll that asks this, so your answers here are the start of one.</p>}
      <section aria-label="Alienbook members">
        <h3 className="text-[15px] font-extrabold text-ab-text">What Alienbook members say</h3>
        {ours?.open && ours.percent
          ? <><Bars q={q} percent={ours.percent} mine={mine} /><p className="mt-2 text-[13px] text-ab-muted">{(ours.total ?? 0).toLocaleString("en-US")} members answered</p></>
          : <p className="mt-1 text-[15px] leading-[22px] text-ab-muted">{results ? `This opens once ${results.minimum} members have answered, to protect each person's answer.` : "Member results aren't available right now."}</p>}
      </section>
      <Link href={q.read.href} className="inline-flex items-center gap-1.5 text-[15px] font-bold text-ab-ink hover:underline">{q.read.label}<ArrowRight className="h-4 w-4" /></Link>
    </div>
  );
}

export function CensusView() {
  const { user, loading } = useAuth();
  const uid = user?.id ?? null;
  const [results, setResults] = useState<CensusResults | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  /** Answers given in this browser before signing in, waiting for the member to add them. */
  const [waiting, setWaiting] = useState<Answers>({});
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (loading) return;
    let live = true;
    const local = readLocal();
    const start = (a: Answers, w: Answers) => { if (!live) return; setAnswers(a); setWaiting(w); setAt(firstOpen(a)); setReady(true); };
    getCensus().then((r) => {
      if (!live) return;
      setResults(r);
      if (!uid) { start(local, {}); return; }
      const mine = cleanAnswers(r.mine);
      start(mine, Object.fromEntries(Object.entries(local).filter(([k]) => !mine[k])));
    }).catch(() => start(uid ? {} : local, uid ? local : {}));
    return () => { live = false; };
  }, [uid, loading]);

  const go = useCallback((i: number) => { moved.current = true; setAt(i); }, []);
  // After moving to another question, the keyboard and the screen reader follow.
  useEffect(() => { if (moved.current) { moved.current = false; heading.current?.focus(); window.scrollTo({ top: 0 }); } }, [at]);

  const choose = async (q: Question, choice: string) => {
    if (busy || answers[q.id] === choice) return;
    if (!uid) { const next = { ...answers, [q.id]: choice }; setAnswers(next); writeLocal(next); return; }
    setBusy(true);
    try {
      setResults(await answerCensus({ [q.id]: choice }));
      setAnswers((a) => ({ ...a, [q.id]: choice }));
    } catch (e) { toast.error("Couldn't save your answer", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const addWaiting = async () => {
    setBusy(true);
    try {
      const r = await answerCensus(waiting);
      const mine = cleanAnswers(r.mine);
      setResults(r); setAnswers(mine); setWaiting({}); writeLocal(null); go(firstOpen(mine));
      toast("Your answers were added");
    } catch (e) { toast.error("Couldn't add your answers", (e as AppError).message); }
    finally { setBusy(false); }
  };
  const forget = async () => {
    setBusy(true);
    try {
      if (uid) { await forgetCensus(); setResults(await getCensus().catch(() => null)); }
      writeLocal(null); setAnswers({}); setWaiting({}); go(0);
      toast("Your answers were deleted");
    } catch (e) { toast.error("Couldn't delete your answers", (e as AppError).message); }
    finally { setBusy(false); }
  };

  const total = QUESTIONS.length;
  const done = Object.keys(answers).length;
  const q = QUESTIONS[at];
  const mine = q ? answers[q.id] : undefined;
  const url = `${siteUrl()}/census`;
  const waitingCount = Object.keys(waiting).length;

  if (!ready) return <div className="space-y-3 px-4 py-6" role="status" aria-label="Loading"><div className="ab-skeleton h-8 w-3/4 rounded" /><div className="ab-skeleton h-12 rounded-xl" /><div className="ab-skeleton h-12 rounded-xl" /><div className="ab-skeleton h-12 rounded-xl" /></div>;

  return (
    <div className="px-4 pb-24 pt-5">
      {uid && waitingCount ? (
        <div className="mb-5 rounded-2xl border border-ab-line bg-ab-surf p-4">
          <p className="text-[15px] font-bold text-ab-text">You answered {waitingCount} {waitingCount === 1 ? "question" : "questions"} before signing in</p>
          <p className="mt-1 text-[14px] leading-5 text-ab-muted">They are only in this browser. Add them to be counted.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={addWaiting} disabled={busy} className={solid}>Add my answers</button>
            <button type="button" onClick={() => { writeLocal(null); setWaiting({}); }} disabled={busy} className={outline}>Discard them</button>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 text-[13px] text-ab-muted">
        <span>{q ? `Question ${at + 1} of ${total}` : "Your census"}</span><span>{done} answered</span>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-ab-surf2" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}><span className="block h-full rounded-full bg-ab-accent transition-[width]" style={{ width: `${(done / total) * 100}%` }} /></div>

      {q ? (
        <section className="mt-6">
          <h2 ref={heading} tabIndex={-1} id="census-q" className="text-[24px] font-extrabold leading-[30px] tracking-[-0.02em] text-ab-text outline-none">{q.prompt}</h2>
          {q.note ? <p className="mt-2 text-[15px] leading-[22px] text-ab-muted">{q.note}</p> : null}
          <div role="group" aria-labelledby="census-q" className="mt-4 space-y-2">
            {q.choices.map((c) => (
              <button key={c.id} type="button" aria-pressed={mine === c.id} disabled={busy} onClick={() => choose(q, c.id)}
                className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-[16px] font-semibold text-ab-text transition-colors ${mine === c.id ? "border-ab-accent bg-ab-accent/10" : "border-ab-line2 hover:bg-ab-text/[0.04]"}`}>
                {c.label}{mine === c.id ? <CircleCheck className="h-5 w-5 shrink-0 text-ab-ink" aria-hidden /> : null}
              </button>
            ))}
          </div>
          {mine ? <Findings q={q} mine={mine} results={results} /> : null}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            {at > 0 ? <button type="button" onClick={() => go(at - 1)} className={outline}><ArrowLeft className="h-4 w-4" />Back</button> : null}
            <button type="button" onClick={() => go(at + 1)} className={mine ? solid : outline}>{at + 1 === total ? "See your census" : mine ? "Next" : "Skip"}<ArrowRight className="h-4 w-4" /></button>
            {mine && uid ? <button type="button" onClick={() => compose.open({ text: `${q.prompt}\n\n${url}` })} className={outline}><MessageCircle className="h-4 w-4" />Discuss</button> : null}
          </div>
        </section>
      ) : (
        <section className="mt-6">
          <h2 ref={heading} tabIndex={-1} className="text-[24px] font-extrabold leading-[30px] tracking-[-0.02em] text-ab-text outline-none">{done ? "Your answers" : "You haven't answered yet"}</h2>
          {!uid && done ? (
            <div className="mt-4 rounded-2xl border border-ab-line bg-ab-surf p-4">
              <p className="text-[15px] leading-[22px] text-ab-text">Your answers are only in this browser. Sign in to add them to the census.</p>
              <Link href="/auth?next=%2Fcensus" className={`${solid} mt-3`}>Sign in or join</Link>
            </div>
          ) : null}
          <ul className="mt-4 divide-y divide-ab-line border-y border-ab-line">
            {QUESTIONS.map((x, i) => (
              <li key={x.id}>
                <button type="button" onClick={() => go(i)} className="block w-full py-3 text-left transition-colors hover:bg-ab-text/[0.03]">
                  <span className="block text-[15px] font-bold leading-5 text-ab-text">{x.prompt}</span>
                  <span className={`mt-0.5 block text-[14px] leading-5 ${answers[x.id] ? "text-ab-ink" : "text-ab-muted"}`}>{x.choices.find((c) => c.id === answers[x.id])?.label ?? "Not answered"}</span>
                  {x.poll ? <span className="mt-0.5 block text-[13px] leading-[18px] text-ab-muted">{x.poll.by.split(",").slice(0, 2).join(",")}: {x.poll.finding}</span> : null}
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <ShareButton url={url} text="Do governments tell us the truth about UFOs? Ten questions, and what the polls say." label="Invite others" />
            {uid ? <button type="button" onClick={() => compose.open({ text: `I took the Truth Census. Ten questions about aliens, secrecy and who we trust.\n\n${url}` })} className={outline}><MessageCircle className="h-4 w-4" />Post about it</button> : null}
          </div>
          <p className="mt-2 text-[13px] text-ab-muted">Sharing never includes your answers.</p>
        </section>
      )}

      <div className="mt-8 border-t border-ab-line pt-4 text-[13px] leading-5 text-ab-muted">
        <p className="flex gap-2"><Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>Your answers are private: other members only ever see percentages. This is what the people here say, not a scientific sample, and the polls beside it were worded a little differently.</span></p>
        {done ? <button type="button" onClick={() => setConfirm(true)} className="mt-3 font-semibold text-ab-text hover:underline">Delete my answers</button> : null}
      </div>
      <ConfirmDialog open={confirm} title="Delete your answers?" body="They are removed from the census for good. You can answer again whenever you like." confirmLabel="Delete" danger onConfirm={forget} onClose={() => setConfirm(false)} />
    </div>
  );
}
