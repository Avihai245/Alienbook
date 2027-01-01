"use client";
// Playing a game, full screen: first what it is and how to play it, then the round itself, then the result and what to
// play next. Every game goes through the same four steps, so nobody has to guess what to do.
import Link from "next/link";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, Hand, HeartCrack, Keyboard, Play, RotateCcw, Trophy, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import { errMessage } from "@/features/extras/shared/api";
import { PRACTICE_SECONDS, logPractice, startPractice } from "@/features/learn/learning";
import { MatchGame, SignalPulse, TriviaGame } from "./BuiltInGames";
import { GameArt } from "./GameCard";
import { GAMES, GAME_BY_KEY, formatScore, type GameEntry } from "./catalog";
import { HOW, SKILLS, coverSrc } from "./howto";
import { dayKey, sessionFor, type Goal, type TrainingLog } from "./training";
import { submitGameScore } from "./api";
import { ShareButton } from "@/features/share/ShareButton";
import { beats, canChallenge, challengeText, challengeUrl } from "@/features/challenge/challenge";
import { Replay } from "@/features/replay/recorder";
import { ShareRound, useMedia } from "@/features/replay/ShareRound";
import type { Paint } from "@/features/replay/scenes";
import type { Round } from "@/features/replay/round";
import * as sfx from "./engine/sfx";

const AbGame = dynamic(() => import("./AbGame").then((m) => m.AbGame), { ssr: false, loading: () => <div className="flex h-full w-full items-center justify-center bg-black"><Spinner label="Loading game" /></div> });

const Demo = dynamic(() => import("./AbGame").then((m) => m.AbGame), { ssr: false, loading: () => null });

/** Counts the seconds someone is really playing (a round is on, and the tab is in front). */
function usePlayPractice(game: string, playing: boolean) {
  const run = useRef<{ game: string; id: Promise<string | null> | null; secs: number; sent: boolean }>({ game, id: null, secs: 0, sent: false });
  useEffect(() => {
    if (run.current.game !== game) run.current = { game, id: null, secs: 0, sent: false };
    if (!playing) return;
    const r = run.current; r.id ??= startPractice("play", game);
    const iv = setInterval(() => {
      if (!r.id || document.visibilityState !== "visible" || r.sent) return;
      if (++r.secs >= PRACTICE_SECONDS.play + 3) { r.sent = true; void r.id.then((x) => { if (x) void logPractice(x, "play", r.secs); }); }
    }, 1000);
    return () => clearInterval(iv);
  }, [game, playing]);
}

/** Counts up to the score, so a result feels earned. */
function Tally({ to, render }: { to: number; render: (n: number) => string }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    let raf = 0; const t0 = performance.now();
    const f = (t: number) => { const u = Math.min(1, (t - t0) / 700); setN(Math.round(to * (1 - Math.pow(1 - u, 3)))); if (u < 1) raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [to]);
  return <><span aria-hidden>{render(n)}</span><span className="sr-only">{render(to)}</span></>;
}

/** The film of the round that just ended, a moment after the result. */
function ReplayRow({ made, onOpen }: { made: Round | null; onOpen: () => void }) {
  const src = useMedia(made);
  return (
    <button onClick={onOpen} disabled={!made} className="mt-4 flex w-full items-center gap-4 rounded-2xl bg-white/10 p-2.5 pr-4 text-left transition-colors enabled:hover:bg-white/20">
      <span className="relative block h-[92px] w-[52px] shrink-0 overflow-hidden rounded-lg bg-black">{!made ? <span className="absolute inset-0 flex items-center justify-center"><Spinner label="Making your video" /></span> : src && made.film ? <video src={src} autoPlay loop muted playsInline aria-hidden tabIndex={-1} className="h-full w-full object-cover" /> : src ? <img src={src} alt="" className="h-full w-full object-cover" /> : null}</span>
      <span className="min-w-0 flex-1"><span className="block text-[18px] font-extrabold leading-6">{!made ? "Making your video" : made.film ? "Share your video" : "Share your result"}</span><span className="mt-0.5 block text-[14px] font-semibold leading-[19px] text-white/75">{made?.film ? "Show how you did it. Friends can play against it." : made ? "Friends can play against your score." : "It is ready in a moment."}</span></span>
      {made ? <ChevronRight className="h-6 w-6 shrink-0 text-white/70" aria-hidden /> : null}
    </button>
  );
}

type Phase = "how" | "count" | "play" | "end" | "result";
type Props = { game: GameEntry; goal: Goal | null; log: TrainingLog; best?: number; target?: number; /** The post a challenge came from. */ from?: string; onFinished: (k: string) => void; onNext: (k: string) => void; onExit: () => void; onBoard: () => void };

export function GameStage(p: Props) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? createPortal(<Stage key={p.game.key} {...p} />, document.body) : null;
}

function Stage({ game, goal, log, best, target, from, onFinished, onNext, onExit, onBoard }: Props) {
  const { user } = useAuth();
  const how = HOW[game.key], skill = SKILLS[game.cat];
  const [phase, setPhase] = useState<Phase>("how");
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [count, setCount] = useState(3);
  const [sound, setSoundOn] = useState(true);
  const [result, setResult] = useState<{ score: number; status: string; best: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null), play = useRef<HTMLButtonElement>(null), api = useRef<{ restart: () => void } | null>(null), over = useRef(false);
  const replay = useRef<Replay | null>(null), paint = useRef<Paint | null>(null), [made, setMade] = useState<Round | null>(null), [sharing, setSharing] = useState(false), shared = useRef(false); shared.current = sharing;
  const exit = useRef(onExit); exit.current = onExit;
  usePlayPractice(game.key, phase === "play");
  useEffect(() => setSoundOn(sfx.soundOn()), []);

  // A dialog over the page: the page behind holds still, Tab stays inside, Escape leaves.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null, o = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); if (shared.current) setSharing(false); else exit.current(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),canvas[tabindex],textarea,input,video[controls]")].filter((x) => x.getClientRects().length && !x.closest("[aria-hidden=true],[inert]"));
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = o; prev?.focus?.({ preventScroll: true }); };
  }, []);
  useEffect(() => { if ((phase === "how" || phase === "result") && !sharing) play.current?.focus({ preventScroll: true }); }, [phase, sharing]);

  const begin = useCallback(() => {
    sfx.wake(); over.current = false; replay.current?.cancel(); replay.current = null; setMade(null); setSharing(false); setResult(null); setScore(0); setRound((n) => n + 1); setCount(3); setPhase("count");
  }, []);
  useEffect(() => {
    if (phase !== "count") return;
    if (count === 0) { sfx.count(true); setPhase("play"); return; }
    sfx.count(false);
    const t = setTimeout(() => setCount(count - 1), 480);
    return () => clearTimeout(t);
  }, [phase, count]);
  useEffect(() => { if (phase === "play" && game.kind === "arcade") api.current?.restart(); }, [phase, game.kind, round]);

  // The round is filmed on this device while it is played, so a good one can be shown afterwards.
  useEffect(() => {
    if (phase !== "play") return;
    try { replay.current = new Replay(game, () => box.current?.querySelector<HTMLCanvasElement>("ab-game canvas") ?? null, () => paint.current, sfx.stream, target); } catch { replay.current = null; }
  }, [phase, game, round, target]);
  useEffect(() => { replay.current?.setScore(score); }, [score]);
  useEffect(() => () => replay.current?.cancel(), []);

  const save = useCallback(async (s: number): Promise<{ status: string; best: boolean }> => {
    if (!user) return { status: "Sign in to save your scores", best: false };
    if (!game.lowerIsBetter && s <= 0) return { status: "Give it another go", best: false };
    try {
      const r = await submitGameScore(game.key, s);
      return { status: r.personal_best ? "Your best ever. Saved to the leaderboard" : r.previous_best != null ? `Saved. Your best is ${formatScore(game, r.previous_best)}` : "Saved to the leaderboard", best: r.personal_best };
    } catch (e) { toast.error("Score not saved", errMessage(e)); return { status: "Not saved: " + errMessage(e), best: false }; }
  }, [user, game]);
  const finish = useCallback((s: number) => {
    if (over.current) return; over.current = true;
    setScore(s); setPhase("end"); onFinished(game.key);
    const r = replay.current, won = target != null && beats(game, s, target);
    if (r && canChallenge(game, s)) void r.end(s, won ? "I beat it" : "My score").then((m) => { if (replay.current === r && (m.film || m.picture)) setMade({ game: game.key, score: s, ...m, beat: won, from }); });
    else r?.cancel();
    const wait = new Promise((r) => setTimeout(r, game.kind === "arcade" ? 900 : 300));
    void Promise.all([save(s), wait]).then(([r]) => { setResult({ score: s, ...r }); setPhase("result"); if (r.best || game.kind !== "arcade") sfx.win(); });
  }, [save, onFinished, game, target, from]);

  // What to play next: the rest of today's training if this game belongs to it, otherwise more of the same skill.
  const session = goal ? sessionFor(goal) : [], inSession = session.includes(game.key);
  const done = goal ? log[dayKey()]?.[goal.key] ?? [] : [];
  const nextKey = inSession ? session.find((k) => k !== game.key && !done.includes(k)) : undefined;
  const next = nextKey ? GAME_BY_KEY.get(nextKey) : undefined;
  const same = GAMES.filter((g) => g.cat === game.cat && g.key !== game.key), at = GAMES.indexOf(game);
  const more = [...same.filter((g) => GAMES.indexOf(g) > at), ...same.filter((g) => GAMES.indexOf(g) < at)].slice(0, 3);
  const inPlay = phase === "count" || phase === "play" || phase === "end" || phase === "result";
  const unit = game.lowerIsBetter ? "moves" : game.unit;

  const beat = target != null && result ? beats(game, result.score, target) : null;
  return (
    <div ref={box} role="dialog" aria-modal="true" aria-labelledby="stage-h" className="ab-stage fixed inset-0 z-[80] flex flex-col overflow-clip bg-[#07070c] text-white">
      <div aria-hidden className="ab-stage-bg absolute inset-[-12%]" style={{ backgroundImage: `url(${coverSrc(game.key)})` }} />
      <div aria-hidden className="absolute inset-0 bg-[#07070c]/75" />
      <header className="relative z-10 flex h-16 shrink-0 items-center gap-3 px-3 pt-[env(safe-area-inset-top)] sm:px-5">
        <button onClick={onExit} aria-label="Close the game" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20"><X className="h-6 w-6" strokeWidth={2.2} /></button>
        {inPlay ? <h2 id="stage-h" className="min-w-0 flex-1 text-[16px] font-extrabold leading-5 sm:text-[19px]">{game.name}{target != null ? <span className="block text-[13px] font-bold text-[#d3f82b] sm:text-[14px]">To beat: {formatScore(game, target)}</span> : null}</h2> : <span className="flex-1" />}
        {inPlay ? <p className="flex items-baseline gap-1.5 rounded-full bg-black/40 px-4 py-1.5"><span key={score} className="ab-bump text-[24px] font-extrabold leading-7 tabular-nums">{score.toLocaleString("en-US")}</span><span className="text-[13px] font-semibold text-white/70">{unit}</span></p> : null}
        <button onClick={() => { const v = !sound; setSoundOn(v); sfx.setSound(v); sfx.wake(); }} aria-pressed={sound} aria-label="Game sounds" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20">{sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
      </header>

      {!inPlay ? (
        <div className="relative z-10 min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid min-h-full w-full max-w-[1080px] content-start items-center gap-5 px-4 pb-32 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:content-center lg:gap-12 lg:pb-10">
            <div className="ab-in relative mx-auto w-full max-w-[min(100%,29dvh)] lg:max-w-[min(500px,70dvh)]">
              <div className="relative aspect-square overflow-hidden rounded-3xl bg-black shadow-[0_24px_70px_-10px_rgba(0,0,0,.8)] ring-1 ring-white/15">
                <GameArt game={game.key} cat={game.cat} eager />
                {game.kind === "arcade" ? <div aria-hidden className="ab-late absolute inset-0"><Demo game={game.key} demo bare /></div> : null}
              </div>
              {game.kind === "arcade" ? <p className="ab-late mt-2.5 flex items-center justify-center gap-1.5 text-[14px] font-bold text-white/85"><span aria-hidden className="ab-live h-2 w-2 rounded-full bg-[#ff4d5e]" />Watch how it is played</p> : null}
            </div>
            <div className="mx-auto w-full max-w-[520px]">
              <p className="ab-in inline-flex rounded-full px-3 py-1 text-[13px] font-extrabold" style={{ background: skill.color, color: skill.ink }}>{game.cat}</p>
              <h2 id="stage-h" className="ab-in mt-2 text-[34px] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[48px]">{game.name}</h2>
              <p className="ab-in mt-1.5 text-[18px] font-semibold leading-6 text-white/85 sm:text-[20px]">{how.line}</p>
              <ol className="mt-5 grid gap-2.5">
                {([[Trophy, "Your goal", how.goal], [Hand, "What to do", how.act], [HeartCrack, "Watch out", how.end]] as const).map(([I, t, s], i) => (
                  <li key={t} className="ab-in flex items-center gap-3.5 rounded-2xl bg-white/10 p-3.5" style={{ animationDelay: `${90 + i * 70}ms` }}>
                    <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: skill.color, color: skill.ink }}><I className="h-6 w-6" strokeWidth={2.2} /></span>
                    <span className="min-w-0"><span className="block text-[13px] font-bold text-white/65">{t}</span><span className="block text-[16px] font-semibold leading-[21px]">{s}</span></span>
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] font-semibold text-white/75">
                {how.keys ? <span className="hidden items-center gap-2 [@media(pointer:fine)]:inline-flex"><Keyboard aria-hidden className="h-5 w-5" />Keyboard: <kbd className="rounded-md bg-white/15 px-2 py-0.5 font-sans font-bold text-white">{how.keys}</kbd></span> : null}
                {best != null ? <span className="inline-flex items-center gap-2"><Trophy aria-hidden className="h-4 w-4 text-[#d3f82b]" />Your best: {formatScore(game, best)}</span> : null}
              </div>
              <div className="fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#07070c] via-[#07070c]/90 to-transparent px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-8 lg:static lg:mt-6 lg:bg-none lg:p-0">
                <button ref={play} onClick={begin} className="ab-play mx-auto flex h-16 w-full max-w-[520px] items-center justify-center gap-2.5 rounded-full bg-[#d3f82b] text-[21px] font-extrabold text-[#0b0e0a] transition-transform hover:scale-[1.02] active:scale-[0.98]"><Play className="h-6 w-6" fill="currentColor" strokeWidth={0} />Play</button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:px-6">
          <div className={`relative w-full ${game.kind === "arcade" ? "max-w-[min(100%,calc(100dvh-150px))] overflow-hidden rounded-3xl bg-black shadow-[0_24px_90px_-10px_rgba(0,0,0,.8)] ring-1 ring-white/15" : "min-h-0 max-w-[560px] flex-1 overflow-y-auto"}`}>
            {game.kind === "arcade" ? <div className="aspect-square"><AbGame game={game.key} bare label={game.name} onReady={(a) => { api.current = a; if (phase === "play") a.restart(); }} onScore={setScore} onOver={finish} /></div>
              : phase === "count" ? <div className="h-full" /> : game.kind === "match" ? <MatchGame key={round} paint={paint} onScore={setScore} onFinish={finish} /> : game.kind === "trivia" ? <TriviaGame key={round} paint={paint} onScore={setScore} onFinish={finish} /> : <SignalPulse key={round} paint={paint} onScore={setScore} onFinish={finish} />}
            {phase === "count" ? <div role="status" className="absolute inset-0 flex items-center justify-center bg-black/45"><span key={count} className="ab-count text-[140px] font-extrabold leading-none">{count || "Go"}</span></div> : null}
          </div>
          <p className="mt-3 min-h-[44px] max-w-[560px] text-center text-[15px] font-semibold leading-5 text-white/80 sm:text-[16px]">{how.act}</p>
        </div>
      )}

      {phase === "result" && result ? (
        <div inert={sharing} className="ab-fade absolute inset-0 z-20 flex items-end justify-center overflow-y-auto bg-black/60 backdrop-blur-sm sm:items-center">
          {result.best || beat ? <div aria-hidden className="ab-confetti pointer-events-none absolute inset-0 overflow-hidden">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ["#d3f82b", skill.color, "#fff", "#ff4a97", "#ffb01f"][i % 5], animationDelay: `${(i % 9) * 90}ms`, animationDuration: `${1900 + (i % 7) * 230}ms` }} />)}</div> : null}
          <div className="ab-sheet relative w-full max-w-[520px] rounded-t-[28px] bg-[#14141d] p-5 pb-[calc(20px+env(safe-area-inset-bottom))] text-center ring-1 ring-white/10 sm:rounded-[28px] sm:p-7">
            {beat ? <p className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-[#d3f82b] px-3 py-1 text-[14px] font-extrabold text-black"><Trophy className="h-4 w-4" strokeWidth={2.5} />You beat it</p> : beat === false ? <p className="text-[15px] font-bold text-white/70">Not yet. The score to beat is {formatScore(game, target!)}</p> : result.best ? <p className="mx-auto inline-flex items-center gap-1.5 rounded-full bg-[#d3f82b] px-3 py-1 text-[14px] font-extrabold text-black"><Trophy className="h-4 w-4" strokeWidth={2.5} />New record</p> : <p className="text-[15px] font-bold text-white/70">Your score</p>}
            <p className="mt-1 text-[52px] font-extrabold leading-[1.1] tracking-[-0.03em] sm:text-[64px]"><Tally to={result.score} render={(n) => (game.unit.startsWith("of") ? `${n} ${game.unit}` : n.toLocaleString("en-US"))} />{game.unit.startsWith("of") ? null : <span className="ml-2 text-[20px] font-bold tracking-normal text-white/60">{unit}</span>}</p>
            <p role="status" className="mt-1 text-[15px] font-semibold text-white/75">{result.status}</p>
            {inSession ? <p className="mt-3 flex items-center justify-center gap-2 text-[15px] font-bold" aria-label={`${Math.min(3, done.length)} of 3 done today`}>{session.map((k) => <span key={k} aria-hidden className={`h-2.5 w-10 rounded-full ${done.includes(k) ? "bg-[#d3f82b]" : "bg-white/20"}`} />)}<span>{done.length >= 3 ? "Today's training is complete" : `${done.length} of 3 today`}</span></p> : null}
            {canChallenge(game, result.score) ? <ReplayRow made={made} onOpen={() => setSharing(true)} /> : null}
            <div className="mt-4 grid gap-2.5">
              {next ? <button ref={play} onClick={() => onNext(next.key)} className="flex h-14 items-center justify-center gap-2 rounded-full bg-[#d3f82b] px-5 text-[18px] font-extrabold text-[#0b0e0a]"><Play className="h-5 w-5" fill="currentColor" strokeWidth={0} />Next: {next.name}</button> : null}
              <button ref={next ? undefined : play} onClick={begin} className={`flex h-14 items-center justify-center gap-2 rounded-full text-[18px] font-extrabold ${beat ? "order-1" : ""} ${next || beat ? "bg-white/10 text-white hover:bg-white/20" : "bg-[#d3f82b] text-[#0b0e0a]"}`}><RotateCcw className="h-5 w-5" strokeWidth={2.5} />Play again</button>
              {canChallenge(game, result.score) ? <ShareButton direct url={challengeUrl(game, result.score)} text={challengeText(game, result.score)} label={beat ? "Send your score back" : "Challenge a friend"} className={`[&>button]:h-14 [&>button]:w-full [&>button]:justify-center [&>button]:border-2 [&>button]:border-[#d3f82b] [&>button]:text-[18px] [&>button]:font-extrabold ${beat ? "[&>button]:bg-[#d3f82b] [&>button]:text-[#0b0e0a] [&>button]:hover:!bg-[#c2e620]" : "[&>button]:text-white"}`} /> : null}
              <div className={`grid grid-cols-2 gap-2.5 ${beat ? "order-2" : ""}`}>
                {user ? <button onClick={onBoard} className="h-12 rounded-full bg-white/10 text-[15px] font-bold hover:bg-white/20">Leaderboard</button> : <Link href={`/auth?next=${encodeURIComponent(`/games?game=${game.key}`)}`} className="flex h-12 items-center justify-center rounded-full bg-white/10 text-[15px] font-bold hover:bg-white/20">Sign in to save</Link>}
                <button onClick={onExit} className="h-12 rounded-full bg-white/10 text-[15px] font-bold hover:bg-white/20">All games</button>
              </div>
            </div>
            {!next ? <div className="mt-6 text-left"><h3 className="text-[15px] font-extrabold">Try one of these</h3>
              <ul className="mt-2.5 grid grid-cols-3 gap-2.5">{more.map((g) => <li key={g.key}><button onClick={() => onNext(g.key)} className="group block w-full text-left"><span className="block aspect-square overflow-hidden rounded-xl"><GameArt game={g.key} cat={g.cat} className="transition-transform duration-300 group-hover:scale-105" /></span><span className="mt-1.5 block text-[13px] font-bold leading-4">{g.name}</span></button></li>)}</ul></div> : null}
          </div>
        </div>
      ) : null}
      {sharing && made ? <ShareRound round={made} onClose={() => setSharing(false)} /> : null}
    </div>
  );
}
