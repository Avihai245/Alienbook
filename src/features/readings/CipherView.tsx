"use client";
// The daily cipher: one line from the Reading Room, every letter swapped for a sign. Tap a sign, then a letter.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Delete } from "lucide-react";
import { BackHeader } from "@/features/thread/PostDetail";
import { CenterSpinner } from "@/components/ui/Spinner";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { CipherSign } from "./glyphs";
import { hrefOf } from "./parts";
import { cipherRef, useFinished } from "./progress";
import { readingById } from "./readings";
import { cipherFor, today, type Cipher } from "./scripts";

const ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
type Saved = { day: number; guess: Record<number, string>; hints: number[] };

export function CipherView() {
  const [day, setDay] = useState<number | null>(null);
  useEffect(() => setDay(today()), []);
  return (
    <main className="min-h-screen border-ab-line pb-16 md:border-x">
      <BackHeader title="Today's cipher" />
      {day === null ? <CenterSpinner /> : <Board c={cipherFor(day)} key={day} />}
    </main>
  );
}

function Board({ c: given }: { c: Cipher }) {
  const [c] = useState(given);
  const { finish } = useFinished();
  const counts = useMemo(() => { const m = new Map<number, number>(); for (const i of c.words.flat()) m.set(i, (m.get(i) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0]); }, [c]);
  const [saved, setSaved] = useState<Saved>(() => {
    try { const s = JSON.parse(localStorage.getItem("ab-cipher") ?? "null") as Saved | null; if (s?.day === c.day && s.guess && Array.isArray(s.hints)) return s; } catch { /* start fresh */ }
    return { day: c.day, guess: {}, hints: [] };
  });
  const [sel, setSel] = useState(counts[0][0]);
  const { guess, hints } = saved;
  const solved = counts.every(([i]) => guess[i] === c.key[i]);
  const full = counts.every(([i]) => guess[i]);
  const doc = readingById(c.reading)!;

  const save = useCallback((s: Saved) => {
    const won = counts.every(([i]) => s.guess[i] === c.key[i]);
    setSaved(s);
    try { localStorage.setItem("ab-cipher", JSON.stringify(s)); } catch { /* private window */ }
    if (won) finish(cipherRef(c.day), s.hints.length > 6 ? 1 : s.hints.length > 3 ? 2 : 3);
  }, [c, counts, finish]);
  const put = useCallback((letter: string | null) => {
    if (solved || hints.includes(sel)) return;
    const g = { ...guess };
    for (const k of Object.keys(g)) if (letter && g[+k] === letter) { if (hints.includes(+k)) return; delete g[+k]; }
    if (letter) g[sel] = letter; else delete g[sel];
    save({ day: c.day, guess: g, hints });
    if (letter) { const order = [...new Set(c.words.flat())], at = order.indexOf(sel); const next = [...order.slice(at + 1), ...order.slice(0, at)].find((i) => !g[i]); if (next !== undefined) setSel(next); }
  }, [c, guess, hints, save, sel, solved]);
  const hint = () => {
    const wrong = (i: number) => guess[i] !== c.key[i];
    const i = wrong(sel) ? sel : counts.find(([k]) => wrong(k))![0];
    const g = { ...guess };
    for (const k of Object.keys(g)) if (g[+k] === c.key[i]) delete g[+k];
    g[i] = c.key[i];
    setSel(i);
    save({ day: c.day, guess: g, hints: [...hints, i] });
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input,textarea,select,[contenteditable],dialog")) return;
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); put(e.key.toUpperCase()); } else if (e.key === "Backspace") { e.preventDefault(); put(null); }
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, [put]);

  return (
    <div className="px-5 py-6 md:px-8">
      <h2 className="font-display text-[32px] font-extrabold leading-[1.1] tracking-[-0.02em] text-ab-text md:text-[38px]">{solved ? "You broke it." : "Someone left you a line."}</h2>
      <p className="mt-3 max-w-[540px] text-[17px] leading-[26px] text-ab-text2">{solved ? `It comes from “${doc.title}”. ${hints.length ? `You used ${hints.length} ${hints.length === 1 ? "hint" : "hints"}.` : "You used no hints."} A new line arrives tomorrow.` : "It comes from a document in our Reading Room. We swapped every letter for a sign we made up. The same sign is always the same letter."}</p>

      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-4" role="group" aria-label="The coded line">
        {c.words.map((w, wi) => (
          <span key={wi} className="flex">{w.map((i, k) => {
            const g = guess[i], on = sel === i && !solved;
            return (
              <button key={k} onClick={() => setSel(i)} aria-pressed={on} aria-label={`Sign ${i + 1}, ${g ? `your letter is ${g}` : "no letter yet"}`} className={`flex w-[30px] flex-col items-center gap-1 rounded-lg py-1.5 md:w-[34px] ${on ? "bg-ab-accent/20 text-ab-text" : "text-ab-muted hover:text-ab-text"}`}>
                <CipherSign i={i} /><span className={`h-7 w-6 border-b-2 text-center text-[20px] font-extrabold leading-7 text-ab-text ${on ? "border-ab-accent" : "border-ab-line2"}`}>{g ?? ""}</span>
              </button>
            );
          })}</span>
        ))}
      </div>
      <p aria-live="polite" className="mt-4 min-h-6 text-[15px] leading-6 text-ab-muted">{full && !solved ? "Every sign has a letter, but something does not fit yet." : ""}</p>

      {solved ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Link href={hrefOf(doc.id)} className="inline-flex h-12 items-center rounded-full bg-ab-accent px-7 text-[16px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">See where it was written</Link>
          <ShareButton url={`${siteUrl()}/learn/cipher`} text={`I broke today's cipher on Alienbook with ${hints.length} ${hints.length === 1 ? "hint" : "hints"}. Your turn.`} />
        </div>
      ) : (
        <>
          <div className="mt-1 space-y-1.5" role="group" aria-label="Letters">
            {ROWS.map((r, ri) => (
              <div key={r} className="flex justify-center gap-1 sm:gap-1.5">
                {[...r].map((x) => { const used = Object.values(guess).includes(x); return <button key={x} onClick={() => put(x)} aria-label={used ? `${x}, in use` : x} className={`h-12 min-w-0 max-w-[46px] flex-1 rounded-lg text-[17px] font-bold ${used ? "bg-ab-surf2 text-ab-muted" : "bg-ab-line text-ab-text hover:bg-ab-line2"}`}>{x}</button>; })}
                {ri === 2 ? <button onClick={() => put(null)} aria-label="Clear this sign" className="flex h-12 max-w-[60px] flex-[1.4] items-center justify-center rounded-lg bg-ab-line text-ab-text hover:bg-ab-line2"><Delete className="h-5 w-5" /></button> : null}
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button onClick={hint} className="h-11 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">Show me one letter</button>
            {hints.length ? <span className="text-[15px] text-ab-muted">{hints.length} shown so far</span> : null}
          </div>
          <section aria-labelledby="count" className="mt-9 border-t border-ab-line pt-6">
            <h3 id="count" className="text-[20px] font-extrabold text-ab-text">Count first</h3>
            <p className="mt-1.5 max-w-[540px] text-[16px] leading-6 text-ab-text2">Al-Kindi, a scholar in Baghdad, described this trick in the 9th century. In long English texts E is the most common letter, then T and A. Here is how often each sign appears.</p>
            <ul className="mt-4 flex flex-wrap gap-2">{counts.map(([i, n]) => <li key={i}><button onClick={() => setSel(i)} aria-pressed={sel === i} aria-label={`Sign ${i + 1} appears ${n} times`} className={`flex h-11 items-center gap-2 rounded-xl border px-2.5 text-[16px] font-bold tabular-nums text-ab-text ${sel === i ? "border-ab-accent bg-ab-accent/15" : "border-ab-line"}`}><CipherSign i={i} size={22} />{n}</button></li>)}</ul>
          </section>
        </>
      )}
    </div>
  );
}
