import "server-only";
import { ImageResponse } from "next/og";
import { Mark, OG_SIZE, loadFonts } from "@/features/share/og";
import { skyArt } from "@/features/star/og";
import { middle } from "./figure";

/** Link preview: a real constellation on the right, the words on the left. */
export async function astrologyCard({ con, over, title, sub, ask = "See your real sky", color = "#D3F82B" }: { con: string; over: string; title: string; sub: string; ask?: string; color?: string }): Promise<ImageResponse> {
  const { width: w, height: h } = OG_SIZE, art = skyArt({ ...middle(con), fov: 52, cx: 0.74, cy: 0.5 }, con, w, h);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#010202", fontFamily: "Inter", color: "#fff" }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <defs><linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0.14" stopColor="#010202" stopOpacity="0.94" /><stop offset="0.64" stopColor="#010202" stopOpacity="0" /></linearGradient></defs>
          {art.lines.map((l, i) => <path key={i} d={l.d} fill="none" stroke={l.own ? color : "#fff"} strokeOpacity={l.own ? 0.95 : 0.14} strokeWidth={l.own ? 4 : 1.2} />)}
          {art.knots.map(([x, y], i) => <circle key={`k${i}`} cx={x} cy={y} r="10" fill={color} />)}
          {art.dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.c} fillOpacity={p.o} />)}
          <rect x="0" y="0" width={w} height={h} fill="url(#l)" />
        </svg>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 720, height: "100%", padding: "56px 0 52px 64px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontWeight: 600, fontSize: 28, color }}>{over}</div>
          <div style={{ display: "flex", marginTop: 12, fontFamily: "Inter Display", fontWeight: 700, fontSize: title.length <= 12 ? 96 : 66, lineHeight: 1.04, letterSpacing: -2.2, maxWidth: 640 }}>{title}</div>
          <div style={{ display: "flex", marginTop: 20, fontSize: 27, lineHeight: 1.35, color: "#D9DCE1", maxWidth: 540 }}>{sub}</div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 24, fontWeight: 600 }}>{ask}</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
