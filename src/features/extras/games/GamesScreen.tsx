"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Play, Search, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { CenterSpinner } from "@/components/ui/Spinner";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAsync, useFeatureFlag } from "@/features/extras/shared/api";
import { ScreenHeader, TabBar } from "@/features/extras/shared/ui";
import { Leaderboard } from "./Leaderboard";
import { CATEGORIES, WORLD_GAMES, worldGame, GAMES, GAME_BY_KEY, mindGameOfDay, type GameEntry } from "./catalog";
import { GameArt, GameCard } from "./GameCard";
import { GameStage } from "./GameStage";
import { dropKeptRound, takeKeptRound } from "@/features/replay/keep";
import { ShareRound } from "@/features/replay/ShareRound";
import type { Round } from "@/features/replay/round";
import { HOW, SKILLS, inkOn } from "./howto";
import { TONE } from "./tones";
import { CipherCard } from "@/features/readings/ScriptsHome";
import { GoalCards, GoalPanel } from "./Training";
import { goalOf, loadLog, recordPlay, saveLog, type TrainingLog } from "./training";
import { myGameBests, type Bests } from "./api";
import { practiceDone, useLearning } from "@/features/learn/learning";

type TabKey = "play" | "board";
const RECENT = "ab_recent_games";
const readRecent = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT) ?? "[]"); return Array.isArray(v) ? v.filter((k) => typeof k === "string" && GAME_BY_KEY.has(k)) : []; } catch { return []; } };

export function GamesScreen() {
  const enabled = useFeatureFlag("features.games", true);
  const { user } = useAuth();
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const tab = (sp.get("tab") === "board" ? "board" : "play") as TabKey;
  const playing = GAME_BY_KEY.get(sp.get("game") ?? "");
  const boardGame = sp.get("board") ?? mindGameOfDay().key;
  const goal = goalOf(sp.get("goal"));
  const skill = CATEGORIES.includes(sp.get("skill") ?? "") ? sp.get("skill") : null;
  const [log, setLog] = useState<TrainingLog>({});
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { setLog(loadLog()); setRecent(readRecent()); }, []);
  // Back from signing up with a film that was made before: it is still here, ready to post.
  const back = sp.get("share") === "1", [kept, setKept] = useState<Round | null>(null);
  useEffect(() => { if (back && user) void takeKeptRound().then((r) => { if (r && GAME_BY_KEY.has(r.game)) setKept(r); }); }, [back, user]);
  const [rounds, setRounds] = useState(0);
  const bests = useAsync<Bests>(() => (user ? myGameBests() : Promise.resolve({})), [user?.id, rounds]);

  const onFinished = useCallback((key: string) => {
    const r = [key, ...readRecent().filter((k) => k !== key)].slice(0, 8);
    try { localStorage.setItem(RECENT, JSON.stringify(r)); } catch { /* private mode */ }
    setRecent(r);
    if (!goal) return;
    const cur = loadLog(), next = recordPlay(cur, goal, key);
    if (next !== cur) { saveLog(next); setLog(next); }
  }, [goal]);
  const setParams = useCallback((p: Record<string, string | null>, push = false) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(p)) { if (v == null) next.delete(k); else next.set(k, v); }
    const qs = next.toString();
    const to = qs ? `${pathname}?${qs}` : pathname;
    if (push) router.push(to, { scroll: false }); else router.replace(to, { scroll: false });   // opening something is a step Back can undo
  }, [sp, router, pathname]);

  if (enabled === null) return <main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>;
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <ScreenHeader title="Games" sub={`${GAMES.length} quick games for your mind.`}>
        <TabBar<TabKey> label="Games sections" active={tab} onPick={(k) => setParams({ tab: k === "play" ? null : k, game: null })}
          tabs={[{ key: "play", label: "Play" }, { key: "board", label: "Leaderboard" }]} />
      </ScreenHeader>
      {!enabled ? <EmptyState title="Games are switched off" body="The team has paused games for now. Your scores are kept." />
        : tab === "board" ? <Leaderboard game={boardGame} onGame={(k) => setParams({ board: k })} onPlay={(k) => (worldGame(k) ? router.push(worldGame(k)!.path) : setParams({ tab: null, game: k }, true))} />
        : goal ? <GoalPanel goal={goal} log={log} bests={bests.data ?? {}} onPlay={(k) => setParams({ game: k }, true)} onBack={() => setParams({ goal: null })} />
        : <Menu log={log} recent={recent} bests={bests.data ?? {}} skill={skill} onSkill={(k) => setParams({ skill: k }, !skill)} onGoal={(k) => { setParams({ goal: k }, true); window.scrollTo({ top: 0 }); }} onPlay={(k) => setParams({ game: k }, true)} />}
      {enabled && playing ? <GameStage game={playing} goal={goal} log={log} best={bests.data?.[playing.key]?.best} onFinished={onFinished} onNext={(k) => setParams({ game: k })}
        onExit={() => { setParams({ game: null }); setRounds((n) => n + 1); }} onBoard={() => setParams({ tab: "board", game: null, board: playing.key })} /> : null}
      {kept ? createPortal(<div role="dialog" aria-modal="true" aria-label="Share your round" className="fixed inset-0 z-[80]"><ShareRound round={kept} onClose={() => { setKept(null); void dropKeptRound(); setParams({ share: null }); }} /></div>, document.body) : null}
    </main>
  );
}

/** The 3D games, first on the page. The training games below stay as they are. */
function OpenWorld() {
  return (
    <section aria-label="3D games" className="px-4 pt-4">
      <Link href="/every-world" className="ab-in group relative block h-[380px] w-full overflow-hidden rounded-3xl bg-[#10131c] text-white sm:h-[340px]">
        <img src="/games/every-world.webp" alt="" width={1600} height={900} className="absolute inset-0 h-full w-full object-cover object-[46%_40%] transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
        <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 flex flex-col p-5 sm:p-7">
          <span className="text-[14px] font-extrabold text-[#d3f82b]">New open world game</span>
          <span className="mt-1 text-[38px] font-extrabold leading-none tracking-[-0.03em] sm:text-[50px]">Every World</span>
          <span className="mt-2 max-w-[520px] text-[16px] font-semibold leading-6 text-white/90">Las Vegas, New York and San Francisco by their real streets. Take a car, take a ship, and leave Earth through a black hole.</span>
          <span className="mt-4 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-[#d3f82b] px-6 text-[16px] font-extrabold text-black transition-transform group-hover:scale-105"><Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />Play free</span>
        </span>
      </Link>
      <div className="mt-3 grid grid-cols-2 gap-3">{WORLD_GAMES.slice(1).map((g) => <Link key={g.key} href={g.path} className="group relative block h-[210px] overflow-hidden rounded-3xl bg-[#10131c] text-white"><img src={g.img} alt="" width={1600} height={900} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]" /><span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" /><span className="absolute inset-x-0 bottom-0 p-4"><b className="block text-[24px] font-extrabold leading-none tracking-[-0.02em] sm:text-[28px]">{g.name}</b><span className="mt-1.5 block text-[14px] font-semibold leading-[19px] text-white/90">{g.desc}</span></span></Link>)}</div>
    </section>
  );
}

/** Today's game, large: the picture says what it is. */
function Hero({ g, onPlay }: { g: GameEntry; onPlay: (k: string) => void }) {
  const s = SKILLS[g.cat];
  return (
    <section aria-label="Game of the day" className="px-4 pt-4">
      <button onClick={() => onPlay(g.key)} className="ab-in group relative block h-[370px] w-full overflow-hidden rounded-3xl text-left sm:h-[300px]" style={{ background: TONE[g.key] ?? s.color, color: inkOn(TONE[g.key] ?? s.color) }}>
        <span aria-hidden className="ab-hero-pic absolute right-1/2 top-0 aspect-square h-[260px] translate-x-1/2 transition-transform duration-700 ease-out group-hover:scale-[1.04] sm:right-0 sm:h-full sm:translate-x-0"><GameArt game={g.key} cat={g.cat} eager /></span>
        <span className="absolute inset-y-0 left-0 flex w-full flex-col justify-end p-5 sm:w-[56%] sm:p-7">
          <span className="text-[14px] font-extrabold">Game of the day</span>
          <span className="mt-1 text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-[46px]">{g.name}</span>
          <span className="mt-1.5 text-[15px] font-semibold leading-5 sm:text-[17px] sm:leading-6">{HOW[g.key]?.line}</span>
          <span className="mt-4 inline-flex h-12 w-fit items-center gap-2 rounded-full bg-black px-6 text-[16px] font-extrabold text-white transition-transform group-hover:scale-105"><Play className="h-4 w-4" fill="currentColor" strokeWidth={0} />Play</span>
        </span>
      </button>
    </section>
  );
}

/** One row of games that slides sideways, with arrows for a mouse. */
function Shelf({ title, sub, games, bests, showSkill, onAll, onPlay }: { title: string; sub?: string; games: GameEntry[]; bests: Bests; showSkill?: boolean; onAll?: () => void; onPlay: (k: string) => void }) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const measure = useCallback(() => { const e = row.current; if (e) setEdge({ l: e.scrollLeft > 8, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 8 }); }, []);
  useEffect(() => { measure(); window.addEventListener("resize", measure); return () => window.removeEventListener("resize", measure); }, [measure, games.length]);
  const go = (d: number) => { const e = row.current; if (e) e.scrollBy({ left: d * e.clientWidth * 0.8, behavior: "smooth" }); };
  const arrow = "hidden h-10 w-10 items-center justify-center rounded-full border border-ab-line2 text-ab-text transition-colors hover:bg-ab-text/[0.08] disabled:opacity-30 [@media(pointer:fine)]:flex";
  return (
    <section className="ab-reveal pt-8" aria-label={title}>
      <div className="flex items-end justify-between gap-3 px-4">
        <div className="min-w-0"><h2 className="text-[23px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">{title}</h2>{sub ? <p className="text-[14px] text-ab-muted">{sub}</p> : null}</div>
        <div className="flex shrink-0 items-center gap-2">
          {onAll ? <button onClick={onAll} aria-label={`See all ${games.length} ${title} games`} className="h-10 rounded-full px-3 text-[14px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">See all {games.length}</button> : null}
          {edge.l || edge.r ? <><button onClick={() => go(-1)} disabled={!edge.l} aria-label={`Back in ${title}`} className={arrow}><ChevronLeft className="h-5 w-5" /></button><button onClick={() => go(1)} disabled={!edge.r} aria-label={`More in ${title}`} className={arrow}><ChevronRight className="h-5 w-5" /></button></> : null}
        </div>
      </div>
      <ul ref={row} onScroll={measure} className="ab-noscroll mt-3 flex snap-x scroll-pl-4 gap-3.5 overflow-x-auto px-4 pb-1">
        {games.map((g) => <li key={g.key} className="w-[148px] shrink-0 snap-start sm:w-[176px]"><GameCard g={g} best={bests[g.key]?.best} showSkill={showSkill} onPlay={onPlay} /></li>)}
      </ul>
    </section>
  );
}

function Menu({ log, recent, bests, skill, onSkill, onGoal, onPlay }: { log: TrainingLog; recent: string[]; bests: Bests; skill: string | null; onSkill: (k: string | null) => void; onGoal: (k: string) => void; onPlay: (k: string) => void }) {
  const { user } = useAuth();
  const played = practiceDone(useLearning(), "play");
  const [q, setQ] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const query = q.trim().toLowerCase();
  const shown = useMemo(() => GAMES.filter((g) => (query ? `${g.name} ${g.desc} ${g.cat} ${HOW[g.key]?.line}`.toLowerCase().includes(query) : g.cat === skill)), [query, skill]);
  const pick = (k: string | null) => { setQ(""); onSkill(k); if (k) requestAnimationFrame(() => list.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const count = (c: string) => GAMES.filter((g) => g.cat === c).length;
  return (
    <div className="pb-12">
      {!query && !skill ? <><OpenWorld /><Hero g={mindGameOfDay()} onPlay={onPlay} /><GoalCards log={log} onGoal={onGoal} /><CipherCard className="mx-4 mt-6" /></> : null}

      <div ref={list} className="scroll-mt-[160px] px-4 pt-8 md:scroll-mt-[110px]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0"><h2 className="text-[23px] font-extrabold leading-7 tracking-[-0.02em] text-ab-text">What do you feel like?</h2><p className="text-[14px] text-ab-muted">{played ? "Today's round counted. Play as long as you like." : user ? "Your first round today earns +3 karma." : "Free to play. Sign in to keep your scores."}</p></div>
          <label className="flex h-11 w-full items-center gap-2 rounded-full bg-ab-surf2 px-4 focus-within:ring-2 focus-within:ring-ab-accent sm:w-[230px]">
            <Search className="h-4 w-4 shrink-0 text-ab-muted" strokeWidth={2} /><span className="sr-only">Search games</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search games" className="w-full bg-transparent text-[16px] text-ab-text placeholder:text-ab-muted focus:outline-none" />
            {q ? <button onClick={() => setQ("")} aria-label="Clear search" className="-mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ab-muted hover:text-ab-text"><X className="h-4 w-4" /></button> : null}
          </label>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="Skills">
          {CATEGORIES.map((c, i) => {
            const s = SKILLS[c], on = skill === c && !query;
            return (
              <li key={c} className={i === 0 ? "col-span-2" : ""}>
                <button aria-pressed={on} onClick={() => pick(on ? null : c)} className={`group relative block h-[92px] w-full overflow-hidden rounded-2xl text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.98] sm:h-[156px] ${on ? "ring-4 ring-ab-text ring-offset-2 ring-offset-ab-bg" : skill && !query ? "opacity-60 hover:opacity-100" : ""}`} style={{ background: TONE[s.cover] ?? s.color, color: inkOn(TONE[s.cover] ?? s.color) }}>
                  <span aria-hidden className="ab-tile-pic absolute -right-3 top-0 aspect-square h-full transition-transform duration-500 group-hover:scale-110"><GameArt game={s.cover} cat={c} eager /></span>
                  <span className="absolute inset-y-0 left-0 flex w-[66%] flex-col justify-end p-3 sm:w-full"><span className="text-[18px] font-extrabold leading-5">{c}</span><span className="mt-0.5 text-[12px] font-semibold leading-[15px]">{s.line}</span></span>
                  <span className="sr-only">, {count(c)} games</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {query || skill ? (
        <section className="px-4 pt-7" aria-live="polite">
          <div className="flex items-center justify-between gap-3"><h2 className="text-[23px] font-extrabold tracking-[-0.02em] text-ab-text">{query ? `${shown.length} found` : `${skill} · ${shown.length} games`}</h2>
            <button onClick={() => { setQ(""); onSkill(null); }} className="h-10 rounded-full px-3 text-[14px] font-bold text-ab-ink hover:bg-ab-text/[0.06]">Show all games</button></div>
          <ul key={query ? "q" : skill} className="mt-4 grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3">{shown.map((g, i) => <li key={g.key} className="ab-in" style={{ animationDelay: `${Math.min(i, 9) * 35}ms` }}><GameCard g={g} best={bests[g.key]?.best} showSkill={!!query} onPlay={onPlay} /></li>)}</ul>
          {!shown.length ? <p className="py-10 text-center text-[16px] text-ab-muted">No game matches. Try “memory”, “stars” or “numbers”.</p> : null}
        </section>
      ) : (
        <>
          {recent.length ? <Shelf title="Play again" games={recent.map((k) => GAME_BY_KEY.get(k)!)} bests={bests} showSkill onPlay={onPlay} /> : null}
          {CATEGORIES.map((c) => <Shelf key={c} title={c} sub={SKILLS[c].line} games={GAMES.filter((g) => g.cat === c)} bests={bests} onAll={() => pick(c)} onPlay={onPlay} />)}
        </>
      )}
    </div>
  );
}
