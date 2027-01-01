"use client";
// Lineage Match, Lineage Trivia and Signal Pulse, played inside the game stage. The stage shows the score, the result
// and saves it: each of these only plays one round and reports onScore and onFinish. A new round is a new mount.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { SPECIES_LIST, type SpeciesInfo } from "@/features/species/species";
import { LineagePhoto } from "@/features/species/LineagePhoto";
import * as sfx from "./engine/sfx";
import { paintMatch, paintPulse, paintTrivia, type Paint } from "@/features/replay/scenes";

function shuffle<T>(a: T[]): T[] {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
  return x;
}
/** `paint` draws the same round on a canvas, so that it can be filmed like the canvas games. */
export type RoundProps = { onScore: (n: number) => void; onFinish: (score: number) => void; paint?: { current: Paint | null } };

// ── Lineage Match ────────────────────────────────────────────────────────
type Card = { uid: number; s: SpeciesInfo };
export function MatchGame({ onScore, onFinish, paint }: RoundProps) {
  const [cards] = useState<Card[]>(() => { const p = shuffle(SPECIES_LIST).slice(0, 8); return shuffle([...p, ...p].map((s, i) => ({ uid: i, s }))); });
  const [open, setOpen] = useState<number[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [lock, setLock] = useState(false);
  const cb = useRef({ onScore, onFinish }); cb.current = { onScore, onFinish };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const flip = (c: Card) => {
    if (lock || open.includes(c.uid) || done.includes(c.uid)) return;
    sfx.wake(); sfx.tick();
    const next = [...open, c.uid];
    if (next.length < 2) return setOpen(next);
    const m = moves + 1; setMoves(m); cb.current.onScore(m);
    const [a, b] = next.map((id) => cards.find((x) => x.uid === id)!);
    if (a.s.key === b.s.key) {
      const d = [...done, a.uid, b.uid]; setDone(d); setOpen([]); sfx.good(d.length / 2);
      if (d.length === cards.length) timer.current = setTimeout(() => cb.current.onFinish(m), 700);
    } else { setOpen(next); setLock(true); timer.current = setTimeout(() => { setOpen([]); setLock(false); }, 850); }
  };
  if (paint) paint.current = (c) => paintMatch(c, cards.map((x) => ({ key: x.s.key, name: x.s.name, up: open.includes(x.uid), done: done.includes(x.uid) })));
  return (
    <div className="flex h-full w-full flex-col justify-center">
      <p className="mb-3 text-center text-[15px] font-semibold text-white/80">Pairs found: <b className="tabular-nums text-white">{done.length / 2} of 8</b></p>
      <div className="grid grid-cols-4 gap-2 sm:gap-2.5" style={{ perspective: 900 }}>
        {cards.map((c) => {
          const isDone = done.includes(c.uid), up = isDone || open.includes(c.uid);
          return (
            <button key={c.uid} onClick={() => flip(c)} aria-label={up ? c.s.name : "Hidden card"} aria-pressed={up} className="ab-flip relative aspect-[4/5] w-full" data-up={up || undefined}>
              <span className="ab-flip-in absolute inset-0">
                <span className="ab-flip-side flex items-center justify-center rounded-xl border-2 border-white/20 bg-gradient-to-br from-[#4d68ff] to-[#1b2fb8] shadow-[inset_0_2px_0_rgba(255,255,255,.35),0_5px_0_#101c7c]">
                  <span aria-hidden className="h-2/5 w-2/5 rotate-45 rounded-lg border-4 border-[#d3f82b]" />
                </span>
                <span className={`ab-flip-side ab-flip-back overflow-hidden rounded-xl border-2 ${isDone ? "border-[#d3f82b]" : "border-white/70"} bg-black`}>
                  <LineagePhoto species={c.s.key} />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1 pb-1 pt-5 text-center text-[11px] font-bold leading-3 text-white sm:text-[13px]">{c.s.name}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Lineage Trivia ───────────────────────────────────────────────────────
type Q = { text: string; correct: string; opts: { key: string; name: string }[] };
export function TriviaGame({ onScore, onFinish, paint }: RoundProps) {
  const [qs] = useState<Q[]>(() => shuffle(SPECIES_LIST).slice(0, 8).map((s) => {
    const esc = s.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return { text: s.description.replace(new RegExp(esc, "gi"), "▮▮▮▮"), correct: s.key, opts: shuffle([s, ...shuffle(SPECIES_LIST.filter((y) => y.key !== s.key)).slice(0, 3)]).map((o) => ({ key: o.key, name: o.name })) };
  }));
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const q = qs[i];
  const pick = (k: string) => { if (picked) return; sfx.wake(); setPicked(k); if (k === q.correct) { setScore(score + 1); onScore(score + 1); sfx.good(score); } else sfx.bad(); };
  const next = () => { if (i + 1 < qs.length) { setI(i + 1); setPicked(null); } else onFinish(score); };
  if (paint) paint.current = (c) => paintTrivia(c, { n: i + 1, of: qs.length, text: q.text, opts: q.opts, correct: q.correct, picked });
  return (
    <div className="mx-auto flex h-full w-full max-w-[560px] flex-col justify-center">
      <div className="flex gap-1.5" aria-hidden>{qs.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors ${k < i || (k === i && picked) ? "bg-[#d3f82b]" : "bg-white/20"}`} />)}</div>
      <p className="mt-5 text-[14px] font-bold text-white/70">Question {i + 1} of {qs.length}: which family is this?</p>
      <p key={i} className="ab-in mt-2 text-[19px] font-semibold leading-7 text-white sm:text-[22px] sm:leading-8" style={{ textWrap: "pretty" }}>{q.text}</p>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        {q.opts.map((o) => {
          const right = o.key === q.correct, mine = picked === o.key;
          return (
            <button key={o.key} onClick={() => pick(o.key)} disabled={!!picked}
              className={`relative flex min-w-0 items-center gap-2.5 overflow-hidden rounded-2xl border-2 p-2 text-left transition-all active:scale-[0.98] ${!picked ? "border-white/15 bg-white/10 hover:border-white/50" : right ? "border-[#d3f82b] bg-[#d3f82b]/20" : mine ? "border-[#ff4d5e] bg-[#ff4d5e]/20" : "border-white/10 bg-white/5 opacity-50"}`}>
              <span aria-hidden className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-black sm:h-16 sm:w-16"><LineagePhoto species={o.key} />
                {picked && (right || mine) ? <span className="absolute inset-0 flex items-center justify-center bg-black/60">{right ? <Check className="h-8 w-8 text-[#d3f82b]" strokeWidth={3.5} /> : <X className="h-8 w-8 text-[#ff8a96]" strokeWidth={3.5} />}</span> : null}</span>
              <span className="min-w-0 flex-1 text-[15px] font-bold leading-[18px] text-white sm:text-[17px]">{o.name}<span className="sr-only">{picked ? (right ? ", correct" : mine ? ", wrong" : "") : ""}</span></span>
            </button>
          );
        })}
      </div>
      <div className="mt-5 h-12">{picked ? <button autoFocus onClick={next} className="ab-in h-12 w-full rounded-full bg-white text-[16px] font-extrabold text-black hover:bg-white/90">{i + 1 >= qs.length ? "See result" : "Next question"}</button> : null}</div>
    </div>
  );
}

// ── Signal Pulse ─────────────────────────────────────────────────────────
const VERDICT = ["Missed", "Close +1", "Good +2", "Perfect +3"];
export function SignalPulse({ onScore, onFinish, paint }: RoundProps) {
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [last, setLast] = useState<number | null>(null);
  const dot = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null);
  const t0 = useRef(0), pos = useRef(2);
  const fin = round >= 10;
  useEffect(() => {
    if (fin) return;
    let raf = 0; t0.current ||= Date.now();
    const f = () => {
      pos.current = 50 + 48 * Math.sin(((Date.now() - t0.current) / 1000) * (1.1 + round * 0.2) * 2);
      if (dot.current && bar.current) dot.current.style.transform = `translate(${(pos.current / 100) * bar.current.clientWidth - 22}px, -50%)`;
      raf = requestAnimationFrame(f);
    };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [round, fin]);
  const lock = useCallback(() => {
    if (fin) return;
    sfx.wake();
    const d = Math.abs(pos.current - 50), got = d < 5 ? 3 : d < 13 ? 2 : d < 25 ? 1 : 0, s = score + got;
    if (got === 3) sfx.perfect(); else if (got) sfx.good(got); else sfx.bad();
    setLast(got); setScore(s); setRound(round + 1); onScore(s);
    if (round + 1 >= 10) setTimeout(() => onFinish(s), 700);
  }, [fin, round, score, onScore, onFinish]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === " " && !e.repeat && !fin && !/^(BUTTON|TEXTAREA|INPUT)$/.test((e.target as HTMLElement)?.tagName)) { e.preventDefault(); lock(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [lock, fin]);
  if (paint) paint.current = (c) => paintPulse(c, { round, at: pos.current, word: last == null ? "Stop in the middle" : VERDICT[last] });
  return (
    <div className="mx-auto flex h-full w-full max-w-[560px] flex-col justify-center" onPointerDown={(e) => { if ((e.target as HTMLElement).tagName !== "BUTTON") lock(); }}>
      <div className="flex gap-1.5" aria-hidden>{Array.from({ length: 10 }, (_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full ${k < round ? "bg-[#d3f82b]" : "bg-white/20"}`} />)}</div>
      <p key={round} className="ab-in mt-8 text-center text-[30px] font-extrabold text-white" aria-live="polite">{last == null ? "Tap in the bright middle" : VERDICT[last]}</p>
      <div ref={bar} aria-hidden className="relative mt-8 h-24 overflow-hidden rounded-full border-2 border-white/15 bg-black/50">
        <span className="absolute inset-y-0 left-[25%] w-[50%] bg-white/10" /><span className="absolute inset-y-0 left-[37%] w-[26%] bg-[#d3f82b]/35" /><span className="absolute inset-y-0 left-[45%] w-[10%] bg-[#d3f82b] shadow-[0_0_40px_#d3f82b]" />
        <span ref={dot} className="absolute left-0 top-1/2 h-11 w-11 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff,#ff8ac0_45%,#ff2f86)] shadow-[0_0_26px_rgba(255,80,150,.8)]" />
      </div>
      <button onClick={lock} disabled={fin} className="mt-10 h-16 w-full rounded-full bg-[#d3f82b] text-[20px] font-extrabold text-black shadow-[0_6px_0_#8ba812] transition-transform active:translate-y-1 active:shadow-[0_2px_0_#8ba812]">Stop</button>
    </div>
  );
}
