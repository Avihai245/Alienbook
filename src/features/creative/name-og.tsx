import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { Mark, OG_SIZE, loadFonts } from "@/features/share/og";
import { sway } from "@/features/brand/figure";
import type { NameSound } from "./name-sound";

/** The link preview: the place, the figure the name draws, and the name when our font can write it. */
export async function nameCard(s: NameSound | null): Promise<ImageResponse> {
  const { width: w, height: h } = OG_SIZE, lime = "#D3F82B", fig = s?.figure ?? { petals: 8, rings: 3, twist: 3 }, color = s?.color ?? "#ffd59a";
  const bg = await readFile(join(process.cwd(), "src/assets/og/sound", `${s?.place ?? "name"}.jpg`)).then((b) => `data:image/jpeg;base64,${b.toString("base64")}`).catch(() => null);
  // The still lines of the figure, sampled on a grid: where the plate hardly moves, sand gathers.
  let dots = ""; const R = 235, N = 92;
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const x = i / N, y = j / N, r = Math.hypot(x, y); if (r > 1 || r < 0.12 || Math.abs(sway(fig, x, y)) > 0.07) continue; dots += `M${(900 + x * R).toFixed(1)} ${(315 + y * R).toFixed(1)}h2.4v2.4h-2.4z`; }
  const latin = s && /^[\u0020-\u024f]+$/.test(s.name) ? s.name : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#010202", fontFamily: "Inter", color: "#fff" }}>
        {bg ? <img src={bg} alt="" width={w} height={h} style={{ position: "absolute", left: 0, top: 0 }} /> : null}
        <div style={{ position: "absolute", display: "flex", left: 0, top: 0, width: w, height: h, background: "linear-gradient(90deg, rgba(1,2,2,.9) 0%, rgba(1,2,2,.5) 60%, rgba(1,2,2,.35) 100%)" }} />
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}><path d={dots} fill={color} /></svg>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 640, height: "100%", padding: "56px 0 52px 64px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontWeight: 600, fontSize: 30, color: lime }}>{latin ? "The sound of" : "Every letter is a note"}</div>
          <div style={{ display: "flex", marginTop: 8, fontFamily: "Inter Display", fontWeight: 700, fontSize: latin ? (latin.length <= 8 ? 120 : latin.length <= 14 ? 76 : 54) : 68, lineHeight: 1.04, letterSpacing: -2.4 }}>{latin ?? (s ? "Hear the sound of this name" : "What does your name sound like?")}</div>
          <div style={{ display: "flex", marginTop: 22, fontSize: 27, color: "#D9DCE1" }}>{s ? "Press play. Then hear your own." : "Type it, hear it, send it as a video."}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
