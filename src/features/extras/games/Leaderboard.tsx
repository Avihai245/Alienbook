"use client";
import Link from "next/link";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAsync } from "@/features/extras/shared/api";
import { DemoBadge, Skeleton } from "@/features/extras/shared/ui";
import { GameArt } from "./GameCard";
import { EVERY_WORLD, GAMES, GAME_BY_KEY, formatScore } from "./catalog";
import { gameLeaderboard } from "./api";

/** Best score per real being for one game. Demo beings are excluded by the server (and labeled if ever present). */
export function Leaderboard({ game, onGame, onPlay }: { game: string; onGame: (k: string) => void; onPlay: (k: string) => void }) {
  const g = game === EVERY_WORLD.key ? EVERY_WORLD : GAME_BY_KEY.get(game);
  const q = useAsync(() => gameLeaderboard(game, 50), [game]);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 border-b border-ab-line px-4 py-3">
        <label htmlFor="lb-game" className="text-[14px] font-semibold text-ab-text">Game</label>
        <span aria-hidden className="h-12 w-12 shrink-0 overflow-hidden rounded-xl">{g === EVERY_WORLD ? <img src="/games/every-world.webp" alt="" className="h-full w-full object-cover object-[42%_50%]" /> : <GameArt game={game} cat={g?.cat ?? GAMES[0].cat} eager />}</span>
        <select id="lb-game" value={game} onChange={(e) => onGame(e.target.value)} className="h-10 min-w-0 flex-1 rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[15px] text-ab-text sm:max-w-[320px]">
          {[EVERY_WORLD, ...GAMES].map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
        </select>
        {q.data ? <p className="text-[13px] text-ab-muted">{q.data.players.toLocaleString("en-US")} {q.data.players === 1 ? "player" : "players"}{g?.lowerIsBetter ? " · fewest moves wins" : ""}</p> : null}
      </div>
      {q.loading && !q.data ? <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        : q.error ? <EmptyState tone="error" title="The board didn't load" body={q.error} action="Try again" onAction={q.reload} />
        : !q.data?.entries.length ? <EmptyState title="No ranked beings yet" body={`Nobody has a score in ${g?.name ?? "this game"} yet. Play a round to enter the board.`} action={`Play ${g?.name ?? ""}`} onAction={() => onPlay(game)} />
        : (
          <>
            <ol className="divide-y divide-ab-line">
              {q.data.entries.map((r) => (
                <li key={r.being.id}>
                  <Link href={`/profile/${r.being.handle}`} className={`flex items-center gap-3 px-4 py-3 transition-colors hover:bg-ab-text/[0.04] ${r.is_me ? "bg-ab-accent/10" : ""}`}>
                    <span className={`w-7 text-center text-[16px] font-bold tabular-nums ${r.rank <= 3 ? "text-ab-ink" : "text-ab-muted"}`}>{r.rank}</span>
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-ab-surf2"><BeingAvatar being={r.being} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1 truncate text-[16px] font-bold text-ab-text"><span className="truncate">{r.being.display_name}</span>{r.is_me ? <span className="font-mono text-[11px] font-normal text-ab-ink">YOU</span> : null}{r.being.is_demo ? <DemoBadge small /> : null}</span>
                      <span className="block truncate text-[14px] text-ab-muted">@{r.being.handle}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[15px] font-bold tabular-nums text-ab-text">{formatScore(g, r.score)}</span>
                  </Link>
                </li>
              ))}
            </ol>
            {q.data.me && !q.data.entries.some((e) => e.is_me) ? <p className="border-t border-ab-line px-4 py-3 text-[14px] text-ab-muted">Your best: <b className="text-ab-text">{formatScore(g, q.data.me.score)}</b> · rank {q.data.me.rank}</p> : null}
          </>
        )}
    </div>
  );
}
