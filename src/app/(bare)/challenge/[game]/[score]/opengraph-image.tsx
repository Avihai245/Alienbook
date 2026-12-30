import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { readScore } from "@/features/challenge/challenge";
import { GAME_BY_KEY, formatScore } from "@/features/extras/games/catalog";
import { TONE } from "@/features/extras/games/tones";
import { Mark, OG_SIZE, OG_TYPE, loadFonts, ogCard } from "@/features/share/og";

export const alt = "A game challenge on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

type P = { game: string; score: string };
export default async function Image({ params }: { params: P | Promise<P> }) {
  const p = await params, game = GAME_BY_KEY.get(p.game), score = game ? readScore(game, p.score) : null;
  if (!game || score == null) return ogCard({ eyebrow: "Games on Alienbook", title: "Can you beat your friends?" });
  const art = await readFile(join(process.cwd(), "src/assets/og/games", `${game.key}.jpg`)).then((b) => `data:image/jpeg;base64,${b.toString("base64")}`).catch(() => null);
  const beat = formatScore(game, score);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#07070c", fontFamily: "Inter", color: "#fff" }}>
        <div style={{ position: "absolute", display: "flex", left: 0, top: 0, width: 1200, height: 630, opacity: 0.5, background: `radial-gradient(circle at 78% 50%, ${TONE[game.key] ?? "#d3f82b"}, #07070c 62%)` }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 660, height: "100%", padding: "56px 0 56px 64px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontWeight: 600, fontSize: 30 }}>{game.name}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 8, fontFamily: "Inter Display", fontWeight: 700, fontSize: beat.length > 9 ? 88 : 112, lineHeight: 1, letterSpacing: -4 }}><span>Beat</span><span style={{ color: "#D3F82B" }}>{beat}</span></div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 28, color: "#D9DCE1" }}>Play now, no account needed</div>
        </div>
        {art ? <img src={art} width={470} height={470} style={{ position: "absolute", right: 64, top: 80, borderRadius: 44, border: "2px solid rgba(255,255,255,.2)" }} /> : null}
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
