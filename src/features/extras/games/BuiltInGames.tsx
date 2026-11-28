"use client";
// Lineage Match, Lineage Trivia and Signal Pulse from Alienbook v2 (S:4171-4234), as React components.
// They report a final score through onFinish; saving it is the caller's job (server-validated RPC).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dna } from "lucide-react";
import { SPECIES_LIST, type SpeciesInfo } from "@/features/species/species";

function shuffle<T>(a: T[]): T[] {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
const code = (s: SpeciesInfo) => s.key.replace(/_/g, "").slice(0, 3).toUpperCase();

function Finish({ title, sub, onAgain, onExit }: { title: string; sub: string; onAgain: () => void; onExit: () => void }) {
  return (
    <div className="mt-6 rounded-2xl border border-ab-line bg-ab-surf p-5 text-center" role="status">
      <p className="text-[28px] font-extrabold text-ab-text">{title}</p>
      <p className="mt-1 text-[15px] text-ab-muted">{sub}</p>
      <div className="mt-4 flex justify-center gap-2">
        <button onClick={onAgain} className="h-10 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Play again</button>
        <button onClick={onExit} className="h-10 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">All games</button>
      </div>
    </div>
  );
}

// ── Lineage Match ────────────────────────────────────────────────────────
type Card = { uid: number; key: string; name: string; code: string; color: string };
export function MatchGame({ onFinish, onExit, status }: { onFinish: (moves: number) => void; onExit: () => void; status: string | null }) {
  const deal = useCallback((): Card[] => {
    const picks = shuffle(SPECIES_LIST).slice(0, 8);
    return shuffle([...picks, ...picks].map((s, i) => ({ uid: i, key: s.key, name: s.name, code: code(s), color: s.badgeColor })));
  }, []);
  const [cards, setCards] = useState<Card[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [lock, setLock] = useState(false);
  const reported = useRef(false);
  const restart = useCallback(() => { setCards(deal()); setOpen([]); setDone([]); setMoves(0); setLock(false); reported.current = false; }, [deal]);
  useEffect(() => { restart(); }, [restart]);
  const fin = cards.length > 0 && done.length === cards.length;
  useEffect(() => { if (fin && !reported.current) { reported.current = true; onFinish(moves); } }, [fin, moves, onFinish]);

  const flip = (c: Card) => {
    if (lock || open.includes(c.uid) || done.includes(c.uid)) return;
    const next = [...open, c.uid];
    if (next.length < 2) return setOpen(next);
    const m = moves + 1; setMoves(m);
    const [a, b] = next.map((id) => cards.find((x) => x.uid === id)!);
    if (a.key === b.key) { setDone((d) => [...d, a.uid, b.uid]); setOpen([]); }
    else { setOpen(next); setLock(true); setTimeout(() => { setOpen([]); setLock(false); }, 750); }
  };
  return (
    <div className="mx-auto max-w-[560px] p-5">
      <div className="flex items-center justify-between">
        <BackBtn onExit={onExit} />
        <p className="text-[14px] text-ab-muted">Moves <span className="font-bold tabular-nums text-ab-text">{moves}</span> · Pairs <span className="font-bold tabular-nums text-ab-text">{done.length / 2} of {cards.length / 2}</span></p>
      </div>
      <div className="mt-5 grid grid-cols-4 gap-2.5">
        {cards.map((c) => {
          const up = open.includes(c.uid) || done.includes(c.uid), isDone = done.includes(c.uid);
          return (
            <button key={c.uid} onClick={() => flip(c)} aria-label={up ? c.name : "Hidden card"} aria-pressed={up}
              className={`flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-xl border transition-colors ${isDone ? "border-ab-accent bg-ab-accent/10" : up ? "border-ab-line2 bg-ab-surf" : "border-ab-line bg-ab-surf2 hover:border-ab-line2"}`}>
              {up ? (<><span className="h-2 w-2 rounded-full" style={{ background: c.color }} /><span className="font-mono text-[14px] font-bold tracking-[0.12em] text-ab-text">{c.code}</span><span className="px-1 text-center text-[11px] leading-3 text-ab-muted">{c.name}</span></>)
                : <Dna className="h-6 w-6 text-ab-line2" strokeWidth={1.25} />}
            </button>
          );
        })}
      </div>
      {fin ? <Finish title="All pairs matched" sub={`${moves} moves${status ? ` · ${status}` : ""}`} onAgain={restart} onExit={onExit} /> : null}
    </div>
  );
}

// ── Lineage Trivia ───────────────────────────────────────────────────────
type Q = { text: string; correct: string; opts: { key: string; name: string }[] };
export function TriviaGame({ onFinish, onExit, status }: { onFinish: (score: number) => void; onExit: () => void; status: string | null }) {
  const make = useCallback((): Q[] => shuffle(SPECIES_LIST).slice(0, 8).map((s) => {
    const esc = s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const text = s.description.replace(new RegExp(esc, "gi"), "▮▮▮▮");
    const opts = shuffle([s, ...shuffle(SPECIES_LIST.filter((y) => y.key !== s.key)).slice(0, 3)]).map((o) => ({ key: o.key, name: o.name }));
    return { text, correct: s.key, opts };
  }), []);
  const [qs, setQs] = useState<Q[]>([]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [fin, setFin] = useState(false);
  const restart = useCallback(() => { setQs(make()); setI(0); setScore(0); setPicked(null); setFin(false); }, [make]);
  useEffect(() => { restart(); }, [restart]);
  const q = qs[i];
  const pick = (k: string) => { if (picked || !q) return; setPicked(k); if (k === q.correct) setScore((s) => s + 1); };
  const next = () => {
    if (!picked) return;
    if (i + 1 < qs.length) { setI(i + 1); setPicked(null); return; }
    setFin(true); onFinish(score);
  };
  return (
    <div className="mx-auto max-w-[620px] p-5">
      <div className="flex items-center justify-between"><BackBtn onExit={onExit} /><p className="text-[14px] text-ab-muted">Score <span className="font-bold tabular-nums text-ab-text">{score}</span></p></div>
      {fin ? <Finish title={`${score} of ${qs.length}`} sub={status ?? "Round complete"} onAgain={restart} onExit={onExit} /> : q ? (
        <>
          <p className="mt-5 text-[13px] text-ab-muted">Question {i + 1} of {qs.length}</p>
          <div className="mt-2 h-1 rounded-full bg-ab-line"><div className="h-full rounded-full bg-ab-accent transition-all" style={{ width: `${((i + (picked ? 1 : 0)) / qs.length) * 100}%` }} /></div>
          <p className="mt-6 text-[13px] font-semibold uppercase tracking-[0.12em] text-ab-ink">Which lineage is this?</p>
          <p className="mt-2 text-[20px] leading-7 text-ab-text" style={{ textWrap: "pretty" }}>{q.text}</p>
          <div className="mt-5 grid gap-2">
            {q.opts.map((o) => {
              const isC = o.key === q.correct;
              const st = !picked ? "border-ab-line hover:border-ab-line2 hover:bg-ab-text/[0.04]" : isC ? "border-ab-accent bg-ab-accent/10" : picked === o.key ? "border-ab-danger bg-ab-danger/10" : "border-ab-line opacity-60";
              return (
                <button key={o.key} onClick={() => pick(o.key)} disabled={!!picked} className={`flex h-12 items-center justify-between rounded-xl border px-4 text-left text-[16px] font-semibold text-ab-text transition-colors ${st}`}>
                  <span>{o.name}</span><span className="text-[13px] text-ab-muted">{picked ? (isC ? "Correct" : picked === o.key ? "Incorrect" : "") : ""}</span>
                </button>
              );
            })}
          </div>
          {picked ? <button autoFocus onClick={next} className="mt-5 h-11 w-full rounded-full bg-ab-text text-[15px] font-bold text-ab-bg hover:bg-ab-text/85">{i + 1 >= qs.length ? "See result" : "Next question"}</button> : null}
        </>
      ) : null}
    </div>
  );
}

// ── Signal Pulse ─────────────────────────────────────────────────────────
export function SignalPulse({ onFinish, onExit, status }: { onFinish: (score: number) => void; onExit: () => void; status: string | null }) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const [pos, setPos] = useState(2);
  const [fin, setFin] = useState(false);
  const t0 = useRef(Date.now());
  const posRef = useRef(2);
  useEffect(() => {
    if (fin) return;
    const id = setInterval(() => {
      const sp = 1.1 + round * 0.2;
      const p = 50 + 48 * Math.sin(((Date.now() - t0.current) / 1000) * sp * 2);
      posRef.current = p; setPos(p);
    }, 32);
    return () => clearInterval(id);
  }, [round, fin]);
  const lockSignal = useCallback(() => {
    if (fin) return;
    const err = Math.abs(posRef.current - 50); const got = err < 5 ? 3 : err < 13 ? 2 : err < 25 ? 1 : 0;
    const r = round + 1, s = score + got;
    setLast(got); setScore(s); setRound(r);
    if (r >= 10) { setFin(true); onFinish(s); }
  }, [fin, round, score, onFinish]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === " " && !fin && (e.target as HTMLElement)?.tagName !== "BUTTON") { e.preventDefault(); lockSignal(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [lockSignal, fin]);
  const again = () => { t0.current = Date.now(); setRound(0); setScore(0); setLast(null); setFin(false); };
  const labels = useMemo(() => ["Missed", "Close", "Good", "Perfect"], []);
  return (
    <div className="mx-auto max-w-[620px] p-5">
      <div className="flex items-center justify-between"><BackBtn onExit={onExit} /><p className="text-[14px] text-ab-muted">Round <span className="font-bold tabular-nums text-ab-text">{Math.min(round + 1, 10)}</span> of 10 · Score <span className="font-bold tabular-nums text-ab-text">{score}</span></p></div>
      <div className="relative mt-10 h-16 overflow-hidden rounded-xl border border-ab-line2 bg-ab-surf" aria-hidden>
        <div className="absolute inset-y-0 left-[43%] w-[14%] border-x border-ab-accent bg-ab-accent/15" />
        <div className="absolute inset-y-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ab-text" style={{ left: `${pos}%` }} />
      </div>
      <p className="mt-4 text-center text-[18px] font-semibold text-ab-text" aria-live="polite">{last == null ? "Ready" : labels[last]}</p>
      {fin ? <Finish title={`${score} of 30`} sub={status ?? "Round complete"} onAgain={again} onExit={onExit} />
        : <button onClick={lockSignal} className="mt-6 h-12 w-full rounded-full bg-ab-accent text-[16px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Lock signal</button>}
    </div>
  );
}

export function BackBtn({ onExit }: { onExit: () => void }) {
  return (
    <button onClick={onExit} className="flex h-9 items-center gap-1.5 rounded-full border border-ab-line2 px-3 text-[14px] font-semibold text-ab-text hover:bg-ab-text/[0.06]">
      <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="m12 19-7-7 7-7M19 12H5" /></svg>Games
    </button>
  );
}
