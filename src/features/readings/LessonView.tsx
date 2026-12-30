"use client";
// One lesson: the rule, a short round, then the same thing on the real object.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { useAuth } from "@/features/auth/AuthProvider";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { Numeral } from "./glyphs";
import { Credit, hrefOf, PhotoDetail } from "./parts";
import { lessonRef, useFinished } from "./progress";
import { readingById } from "./readings";
import { LESSONS, lessonById, round, type Lesson, type Question } from "./scripts";

const BTN = "inline-flex h-12 items-center justify-center rounded-full bg-ab-accent px-7 text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover";
const GHOST = "inline-flex h-12 items-center justify-center rounded-full border border-ab-line2 px-6 text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.04]";
export const lessonHref = (id: string) => `/learn/scripts/${id}`;

export function LessonView({ id }: { id: string }) { return <Player key={id} l={lessonById(id) as Lesson} />; }

function Player({ l }: { l: Lesson }) {
  const { user } = useAuth();
  const { finish } = useFinished();
  const doc = readingById(l.reading)!;
  const [seed, setSeed] = useState(1);
  const [step, setStep] = useState(-1); // -1 the rule, then the questions, then the end
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);
  const qs = useMemo<Question[]>(() => [...round(l, seed), { box: l.real.box, n: l.real.script?.ns[0], options: l.real.options, answer: l.real.answer, why: l.real.why }], [l, seed]);
  useEffect(() => { if (step >= 0) { head.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); } }, [step]);
  const q = qs[step], last = step === qs.length - 1, over = step >= qs.length;
  const next = LESSONS[(LESSONS.indexOf(l) + 1) % LESSONS.length];

  const pick = (i: number) => { if (picked !== null) return; setPicked(i); if (i === q.answer) setRight((r) => r + 1); };
  const go = () => {
    if (last) finish(lessonRef(l.id), Math.round((right / qs.length) * 3));
    setPicked(null); setStep((s) => s + 1);
  };
  const again = () => { setSeed((s) => s + 1); setRight(0); setPicked(null); setStep(0); };

  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title={l.title} />
      {step < 0 ? (
        <div className="px-5 py-6 md:px-8">
          <h2 className="font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text md:text-[38px]">{l.title}</h2>
          <p className="mt-3 max-w-[540px] text-[18px] leading-[27px] text-ab-text2">{l.lead}</p>
          {l.num ? (
            <ul className="mt-6 flex flex-wrap gap-2.5">{l.num.key.map((n) => (
              <li key={n} className="flex min-h-[116px] min-w-[84px] flex-col items-center justify-between gap-3 rounded-2xl border border-ab-line px-4 py-3 text-ab-text">
                <span className="flex flex-1 items-center"><Numeral script={l.num!.script} n={n} /></span><b className="text-[17px] tabular-nums">{n}</b>
              </li>))}</ul>
          ) : <div className="mt-6 max-w-[420px]"><PhotoDetail photo={doc.photo} box={[1.5, 72.6, 48, 9]} /></div>}
          <ul className="mt-6 max-w-[560px] space-y-3">{l.rule.map((x) => <li key={x} className="border-l-2 border-ab-accent pl-4 text-[17px] leading-[26px] text-ab-text">{x}</li>)}</ul>
          <button onClick={() => setStep(0)} className={`${BTN} mt-8`}>Try it</button>
        </div>
      ) : over ? (
        <div className="px-5 py-8 md:px-8">
          <h2 ref={head} tabIndex={-1} className="font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text outline-none md:text-[38px]">{right === qs.length ? "Every one right." : right * 2 >= qs.length ? "You can read this now." : "A good first look."}</h2>
          <p className="mt-3 max-w-[540px] text-[18px] leading-[27px] text-ab-text2">{right} of {qs.length} right. The last one was the real thing, from {doc.year}.</p>
          {!user ? <p className="mt-3 text-[16px] leading-6 text-ab-muted"><Link href={`/auth?mode=signup&next=${encodeURIComponent(lessonHref(l.id))}`} className="font-bold text-ab-ink underline!">Join Alienbook</Link> to keep your streak and earn karma for each lesson.</p> : null}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={hrefOf(doc.id)} className={BTN}>Read the whole document</Link>
            <button onClick={again} className={GHOST}>Go again</button>
          </div>
          <div className="mt-5"><ShareButton url={`${siteUrl()}${lessonHref(l.id)}`} text={`I got ${right} of ${qs.length} in “${l.title}” on Alienbook. Can you read it?`} /></div>
          <Link href={lessonHref(next.id)} className="mt-9 block rounded-2xl border border-ab-line p-4 transition-colors hover:bg-ab-text/[0.03]"><span className="text-[14px] text-ab-muted">Next lesson</span><span className="block text-[18px] font-extrabold leading-6 text-ab-text">{next.title}</span></Link>
        </div>
      ) : (
        <div className="px-5 py-6 md:px-8">
          <div role="progressbar" aria-label="Lesson progress" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={step} className="h-1.5 overflow-hidden rounded-full bg-ab-line"><div className="h-full rounded-full bg-ab-accent transition-[width]" style={{ width: `${(step / qs.length) * 100}%` }} /></div>
          <h2 ref={head} tabIndex={-1} className="mt-6 text-[22px] font-extrabold leading-7 text-ab-text outline-none">{last ? l.real.q : l.words ? "Which word is this?" : "Which number is this?"}</h2>
          <div className="mt-5 flex min-h-[170px] items-center justify-center rounded-2xl border border-ab-line px-4 py-5 text-ab-text">
            {q.box ? <div className={`flex w-full justify-center ${last ? "" : "max-w-[300px]"}`}><PhotoDetail photo={doc.photo} box={q.box} /></div> : <Numeral script={l.num!.script} n={q.n!} />}
          </div>
          {q.box ? <p className="mt-2 text-[13px] leading-5 text-ab-muted"><Credit photo={doc.photo} /></p> : null}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {q.options.map((o, i) => {
              const good = picked !== null && i === q.answer, bad = picked === i && i !== q.answer;
              return <button key={o} onClick={() => pick(i)} aria-disabled={picked !== null} className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-[17px] font-bold leading-5 text-ab-text ${good ? "border-ab-accent bg-ab-accent/15" : bad ? "border-red-500 bg-red-500/10" : picked === null ? "border-ab-line2 hover:bg-ab-text/[0.04]" : "border-ab-line opacity-60"}`}>{good ? <Check aria-hidden className="h-5 w-5" /> : bad ? <X aria-hidden className="h-5 w-5" /> : null}{o}</button>;
            })}
          </div>
          <div aria-live="polite" className="mt-5 min-h-[120px]">
            {picked !== null ? <><p className="text-[17px] leading-[26px] text-ab-text"><b>{picked === q.answer ? "Yes. " : "Not this one. "}</b>{q.why}</p><button onClick={go} className={`${BTN} mt-4`}>{last ? "Finish" : step === qs.length - 2 ? "Now the real one" : "Next"}</button></> : null}
          </div>
        </div>
      )}
    </main>
  );
}
