"use client";
// What a friend's challenge link opens: the game, the score to beat, and one button that starts playing.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Play } from "lucide-react";
import { GuestTop } from "@/features/landing/chrome";
import { GameArt } from "@/features/extras/games/GameCard";
import { GameStage } from "@/features/extras/games/GameStage";
import { GAME_BY_KEY, formatScore } from "@/features/extras/games/catalog";
import { HOW } from "@/features/extras/games/howto";
import { TONE } from "@/features/extras/games/tones";

export function ChallengeScreen({ gameKey, target, from }: { gameKey: string; target: number; from?: string }) {
  const game = GAME_BY_KEY.get(gameKey)!, router = useRouter(), [open, setOpen] = useState(false), how = HOW[game.key];
  return (
    <div className="relative flex min-h-[100svh] flex-col overflow-hidden bg-[#07070c] text-white">
      <div aria-hidden className="absolute inset-0 opacity-45" style={{ background: `radial-gradient(90% 70% at 70% 30%, ${TONE[game.key] ?? "#d3f82b"}, transparent 70%)` }} />
      <GuestTop />
      <main id="main" className="relative mx-auto grid w-full max-w-[1100px] flex-1 content-center items-center gap-7 px-5 pb-12 sm:px-8 lg:grid-cols-2 lg:gap-16">
        <div className="ab-in mx-auto aspect-square w-full max-w-[min(100%,36svh)] overflow-hidden rounded-[32px] shadow-[0_30px_90px_-10px_rgba(0,0,0,.8)] ring-1 ring-white/15 lg:order-2 lg:max-w-[480px]"><GameArt game={game.key} cat={game.cat} eager /></div>
        <div className="ab-in text-center lg:text-left">
          <p className="text-[17px] font-bold text-white/85">A friend challenges you in {game.name}</p>
          <h1 className="mt-2 text-[clamp(48px,8vw,104px)] leading-[.95] text-white" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.04em" }}>Beat <span style={{ color: "#d3f82b" }}>{formatScore(game, target)}</span></h1>
          <p className="mx-auto mt-4 max-w-[440px] text-[18px] leading-[26px] text-white/85 lg:mx-0">{how?.act}</p>
          <button type="button" onClick={() => setOpen(true)} className="mt-7 inline-flex h-16 w-full max-w-[420px] items-center justify-center gap-2.5 rounded-full bg-[#d3f82b] text-[21px] font-extrabold text-[#0b0e0a] transition-colors hover:bg-[#c2e620]"><Play className="h-6 w-6" fill="currentColor" strokeWidth={0} />Take the challenge</button>
          <p className="mt-4 text-[15px] text-white/75">Free, no account needed. <Link href="/games" className="font-bold text-white hover:text-white hover:underline">See all games</Link></p>
        </div>
      </main>
      {open ? <GameStage game={game} goal={null} log={{}} target={target} from={from} onFinished={() => undefined} onNext={(k) => router.push(`/games?game=${k}`)} onExit={() => setOpen(false)} onBoard={() => router.push(`/games?tab=board&board=${game.key}`)} /> : null}
    </div>
  );
}
