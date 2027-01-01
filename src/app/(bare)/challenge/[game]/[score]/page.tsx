import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChallengeScreen } from "@/features/challenge/ChallengeScreen";
import { readScore } from "@/features/challenge/challenge";
import { readFrom } from "@/features/challenge/play";
import { GAME_BY_KEY, formatScore } from "@/features/extras/games/catalog";

type P = { params: Promise<{ game: string; score: string }> };
async function read(params: P["params"]) { const p = await params, game = GAME_BY_KEY.get(p.game), score = game ? readScore(game, p.score) : null; return game && score != null ? { game, score } : null; }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await read(params);
  if (!c) return { robots: { index: false } };
  const title = `Beat ${formatScore(c.game, c.score)} in ${c.game.name}`, description = `A friend challenges you. ${c.game.desc} Play now, no account needed.`;
  return { title, description, robots: { index: false, follow: true }, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params, searchParams }: P & { searchParams: Promise<{ from?: string | string[] }> }) {
  const c = await read(params);
  if (!c) notFound();
  return <ChallengeScreen gameKey={c.game.key} target={c.score} from={readFrom((await searchParams).from)} />;
}
