"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AudioLines, Blocks, BrainCircuit, Eye, Grid2x2, Play, Rocket, Search, Target, Worm, Zap, type LucideIcon } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner, Spinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { toast } from "@/components/ui/toast";
import { errMessage, useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { ScreenHeader, TabBar, chipCls } from "@/features/extras/shared/ui";
import { MatchGame, SignalPulse, TriviaGame, BackBtn } from "./BuiltInGames";
import { CipherCard } from "@/features/readings/ScriptsHome";
import { Leaderboard } from "./Leaderboard";
import { CATEGORIES, COVER_OF, GAMES, GAME_BY_KEY, mindGameOfDay, formatScore, type GameEntry } from "./catalog";
import { GoalCards, GoalPanel } from "./Training";
import { goalOf, loadLog, recordPlay, saveLog, sessionFor, dayKey, type Goal, type TrainingLog } from "./training";
import { myGameBests, submitGameScore } from "./api";
import { PRACTICE_SECONDS, logPractice, practiceDone, startPractice, useLearning } from "@/features/learn/learning";

// The canvas engine (52 games plus the <ab-game>/<ab-cover> custom elements, ~38 KB gzip) is split out of
// the route bundle and loaded in the browser only: it installs window.ABG and custom elements.
// All three share one chunk. Placeholders keep the square canvas size so nothing jumps when it arrives.
const DemoGame = dynamic(() => import("./AbGame").then((m) => m.AbGame), {
  ssr: false, loading: () => <div aria-hidden className="aspect-square w-full bg-black" />,
});
const PlayableGame = dynamic(() => import("./AbGame").then((m) => m.AbGame), {
  ssr: false, loading: () => <div className="flex aspect-square w-full items-center justify-center bg-black"><Spinner label="Loading game" /></div>,
});
const GameCover = dynamic(() => import("./AbGame").then((m) => m.AbCover), {
  ssr: false, loading: () => <div aria-hidden className="absolute inset-0 bg-black" />,
});

type TabKey = "play" | "board";
const ICONS: Record<GameEntry["icon"], LucideIcon> = { Grid2x2, BrainCircuit, Worm, Blocks, Rocket, AudioLines, Target, Zap, Eye };

export function GamesScreen() {
  const enabled = useFeatureFlag("features.games", true);
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = (sp.get("tab") === "board" ? "board" : "play") as TabKey;
  const playing = sp.get("game");
  const boardGame = sp.get("board") ?? mindGameOfDay().key;
  const goal = goalOf(sp.get("goal"));
  const [log, setLog] = useState<TrainingLog>({});
  useEffect(() => setLog(loadLog()), []);
  const onFinished = useCallback((key: string) => {
    if (!goal) return;
    const cur = loadLog(), next = recordPlay(cur, goal, key);
    if (next !== cur) { saveLog(next); setLog(next); }
  }, [goal]);
  const setParams = useCallback((p: Record<string, string | null>, push = false) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(p)) { if (v == null) next.delete(k); else next.set(k, v); }
    const qs = next.toString();
    const to = qs ? `${pathname}?${qs}` : pathname;
    if (push) router.push(to); else router.replace(to, { scroll: false });   // opening a game is a step Back can undo
  }, [sp, router, pathname]);

  if (enabled === null) return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Games" sub="Short rounds for memory, attention and reasoning.">
        <TabBar<TabKey> label="Games sections" active={tab} onPick={(k) => setParams({ tab: k === "play" ? null : k, game: null })}
          tabs={[{ key: "play", label: "Play" }, { key: "board", label: "Leaderboard" }]} />
      </ScreenHeader>
      {!enabled ? <EmptyState title="Games are switched off" body="The team has paused games for now. Your scores are kept." />
        : tab === "board" ? <Leaderboard game={boardGame} onGame={(k) => setParams({ board: k })} onPlay={(k) => setParams({ tab: null, game: k }, true)} />
        : playing && GAME_BY_KEY.has(playing) ? <Player game={GAME_BY_KEY.get(playing)!} goal={goal} log={log} onFinished={onFinished} onNext={(k) => setParams({ game: k })} onExit={() => setParams({ game: null })} onBoard={() => setParams({ tab: "board", game: null, board: playing })} />
        : <Menu key={goal?.key ?? "all"} goal={goal} log={log} onGoal={(k) => setParams({ goal: k }, true)} onPlay={(k) => setParams({ game: k }, true)} />}
    </main>
  );
}

/** Mounts its children only while the tile is on screen, so 59 live previews never run at once. */
function LazyPreview({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className="absolute inset-0 flex items-center justify-center">{on ? <div className="aspect-square h-full">{children}</div> : null}</div>;
}

function Tile({ g, tag, best, onPlay }: { g: GameEntry; tag: string; best?: number; onPlay: (k: string) => void }) {
  const I = ICONS[g.icon];
  return (
    <button onClick={() => onPlay(g.key)} title={g.desc} className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-ab-line bg-ab-surf text-left transition-all hover:-translate-y-0.5 hover:border-ab-accent active:scale-[0.97]">
      <span className="relative block aspect-square w-full overflow-hidden bg-black">
        {g.kind === "arcade" ? <LazyPreview><DemoGame game={g.key} demo /></LazyPreview> : <GameCover game={COVER_OF[g.key] ?? "match"} />}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
        <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-[#d3f82b]"><I className="h-4 w-4" strokeWidth={2} /></span>
        {best != null ? <span className="absolute right-2 top-2 rounded-full bg-ab-accent px-1.5 py-0.5 text-[11px] font-bold text-ab-onaccent">{formatScore(g, best)}</span> : null}
        <span className="absolute inset-x-2.5 bottom-2"><span className="block truncate text-[14px] font-extrabold leading-[18px] text-white">{g.name}</span><span className="block truncate text-[12px] font-semibold text-white/75">{tag}</span></span>
      </span>
    </button>
  );
}

function Menu({ goal, log, onGoal, onPlay }: { goal: Goal | null; log: TrainingLog; onGoal: (k: string | null) => void; onPlay: (k: string) => void }) {
  const { user } = useAuth();
  const played = practiceDone(useLearning(), "play");
  const bests = useAsync(() => (user ? myGameBests() : Promise.resolve({})), [user?.id]);
  const best = (k: string) => (bests.data as Record<string, { best: number }> | null)?.[k]?.best;
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const pool = goal ? goal.games.map((k) => GAME_BY_KEY.get(k)).filter((g): g is GameEntry => !!g) : GAMES;
  const shown = pool.filter((g) => (cat === "all" || g.cat === cat) && (!q || (g.name + " " + g.desc).toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      {goal ? <GoalPanel goal={goal} log={log} onPlay={onPlay} onBack={() => onGoal(null)} /> : <><GoalCards log={log} onGoal={onGoal} /><CipherCard className="mx-4 mt-6" /></>}
      <div className="px-4 pb-2 pt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0"><h2 className="text-[21px] font-extrabold tracking-[-0.02em] text-ab-text">{goal ? "More games for this path" : `All ${GAMES.length} games`}</h2><p className="text-[14px] text-ab-muted">{played ? "Today's round counted. Play on as long as you like." : user ? "Your first round today earns +3 karma." : "Free to play. Sign in to keep your scores."}</p></div>
          <label className="flex h-11 w-full items-center gap-2 rounded-full bg-ab-line px-4 focus-within:ring-1 focus-within:ring-ab-accent sm:w-[220px]">
            <Search className="h-4 w-4 shrink-0 text-ab-muted" strokeWidth={2} /><span className="sr-only">Search games</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search games" className="w-full bg-transparent text-[15px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
          </label>
        </div>
        {goal ? null : <div className="ab-noscroll mt-3 flex gap-1.5 overflow-x-auto" role="group" aria-label="Categories">
          {["all", ...CATEGORIES].map((c) => <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)} className={chipCls(cat === c)}>{c === "all" ? "All" : c}</button>)}
        </div>}
      </div>
      <div className="grid grid-cols-3 gap-2.5 px-4 pb-10 pt-3 sm:grid-cols-4 lg:grid-cols-5">{shown.map((g) => <Tile key={g.key} g={g} tag={g.cat} best={best(g.key)} onPlay={onPlay} />)}</div>
      {!shown.length ? <p className="px-5 pb-8 text-center text-[15px] text-ab-muted">No games match.</p> : null}
    </>
  );
}

/** Counts the seconds someone is really playing (after the first tap or key, while the tab is in front). */
function usePlayPractice(game: string) {
  useEffect(() => {
    let id: Promise<string | null> | null = null, secs = 0, sent = false;
    const begin = () => { id ??= startPractice("play", game); };
    const iv = setInterval(() => {
      if (!id || document.visibilityState !== "visible" || sent) return;
      if (++secs >= PRACTICE_SECONDS.play + 3) { sent = true; void id.then((x) => { if (x) void logPractice(x, "play", secs); }); }
    }, 1000);
    window.addEventListener("pointerdown", begin); window.addEventListener("keydown", begin);
    return () => { clearInterval(iv); window.removeEventListener("pointerdown", begin); window.removeEventListener("keydown", begin); };
  }, [game]);
}

/** Plays one game and saves the final score through the server-validated RPC. */
function Player({ game, goal, log, onFinished, onNext, onExit, onBoard }: { game: GameEntry; goal: Goal | null; log: TrainingLog; onFinished: (k: string) => void; onNext: (k: string) => void; onExit: () => void; onBoard: () => void }) {
  const { user } = useAuth();
  const [live, setLive] = useState(0);
  const [result, setResult] = useState<{ score: number; status: string; best: boolean } | null>(null);
  const [restart, setRestart] = useState<(() => void) | null>(null);
  useEffect(() => { setResult(null); setLive(0); }, [game.key]);
  usePlayPractice(game.key);

  const save = useCallback(async (score: number): Promise<{ status: string; best: boolean }> => {
    if (!user) return { status: "Sign in to save your score", best: false };
    if (!game.lowerIsBetter && score <= 0) return { status: "Score 0 · not saved", best: false };
    try {
      const r = await submitGameScore(game.key, score);
      if (r.personal_best) toast("New personal best", `${game.name}: ${formatScore(game, score)}`);
      return { status: r.personal_best ? "New personal best · saved to the leaderboard" : "Saved to the leaderboard", best: r.personal_best };
    } catch (e) { toast.error("Score not saved", errMessage(e)); return { status: "Not saved: " + errMessage(e), best: false }; }
  }, [user, game]);
  const finish = useCallback(async (score: number) => { onFinished(game.key); const r = await save(score); setResult({ score, ...r }); }, [save, onFinished, game.key]);
  // Next unfinished game of today's session, when this one belongs to it.
  const session = goal ? sessionFor(goal) : [];
  const doneToday = goal ? log[dayKey()]?.[goal.key] ?? [] : [];
  const nextKey = session.includes(game.key) ? session.find((k) => k !== game.key && !doneToday.includes(k)) : undefined;
  const next = nextKey ? GAME_BY_KEY.get(nextKey) : undefined;

  if (game.kind === "match") return <MatchGame onFinish={finish} onExit={onExit} status={result?.status ?? null} />;
  if (game.kind === "trivia") return <TriviaGame onFinish={finish} onExit={onExit} status={result?.status ?? null} />;
  if (game.kind === "signal") return <SignalPulse onFinish={finish} onExit={onExit} status={result?.status ?? null} />;
  return (
    <div className="mx-auto w-full max-w-[560px] p-4">
      <div className="flex items-center justify-between gap-3">
        <BackBtn onExit={onExit} />
        <h2 className="min-w-0 truncate text-[17px] font-extrabold text-ab-text">{game.name}</h2>
        <p className="w-16 text-right text-[15px] font-bold tabular-nums text-ab-ink" aria-live="off">{live}</p>
      </div>
      <div className="mt-3 overflow-hidden rounded-2xl border border-ab-line">
        <PlayableGame key={game.key} game={game.key} label={game.name} onScore={setLive} onReady={(api) => setRestart(() => api.restart)}
          onOver={(s) => { setLive(s); void finish(s); }} />
      </div>
      <p className="mt-3 text-center text-[13px] text-ab-muted">{game.help}</p>
      {result ? (
        <div className="mt-4 rounded-2xl border border-ab-line bg-ab-surf p-5 text-center" role="status">
          <p className="text-[28px] font-extrabold text-ab-text">{formatScore(game, result.score)}</p>
          <p className={`mt-1 text-[14px] ${result.best ? "font-bold text-ab-ink" : "text-ab-muted"}`}>{result.status}</p>
          {goal && session.includes(game.key) ? <p className="mt-3 text-[14px] font-bold text-ab-text">{doneToday.length >= 3 ? "Today's session is complete" : `${doneToday.length} of 3 done today`}</p> : null}
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {next ? <button onClick={() => onNext(next.key)} className="h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Next: {next.name}</button> : null}
            <button onClick={() => { setResult(null); setLive(0); restart?.(); }} className={next ? "h-11 rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]" : "h-11 rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover"}>Play again</button>
            <button onClick={onBoard} className="h-11 rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.06]">Leaderboard</button>
            {!user ? <Link href={`/auth?next=${encodeURIComponent(`/games?game=${game.key}`)}`} className="flex h-11 items-center rounded-full border border-ab-line2 px-6 text-[15px] font-bold text-ab-text">Sign in</Link> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
