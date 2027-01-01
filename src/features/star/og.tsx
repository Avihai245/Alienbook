import "server-only";
import { ImageResponse } from "next/og";
import { Mark, OG_SIZE, loadFonts } from "@/features/share/og";
import { SKY, projector, tint, type View } from "./draw";
import type { Found } from "./star";

/** The stars and constellation lines of a view, as shapes for a link preview. */
export function skyArt(v: View, con: string, w: number, h: number) {
  const at = projector(v, w, h);
  const dots: { x: number; y: number; r: number; c: string; o: number }[] = [];
  for (let i = 0; i < SKY.stars.length; i += 4) { const m = SKY.stars[i + 2], q = m < 5 ? at(SKY.stars[i], SKY.stars[i + 1]) : null; if (q && q[0] > -5 && q[0] < w + 5 && q[1] > -5 && q[1] < h + 5) dots.push({ x: Math.round(q[0]), y: Math.round(q[1]), r: +Math.max(0.8, 4.6 - 0.8 * m).toFixed(1), c: tint(SKY.stars[i + 3]), o: +Math.min(1, 1.1 - 0.14 * m).toFixed(2) }); }
  const lines = SKY.lines.map(([n, ...parts]) => ({ own: n === con, d: parts.map((p) => { let out = "", pen = false; for (let i = 0; i < p.length; i += 2) { const q = at(p[i], p[i + 1]); if (!q || Math.abs(q[0]) > 3000 || Math.abs(q[1]) > 3000) { pen = false; continue; } out += `${pen ? "L" : "M"}${Math.round(q[0])} ${Math.round(q[1])}`; pen = true; } return out; }).join("") })).filter((l) => l.d);
  const own = SKY.lines.find(([n]) => n === con)?.slice(1) as number[][] | undefined;
  const knots = (own ?? []).flatMap((p) => Array.from({ length: p.length / 2 }, (_, i) => at(p[i * 2], p[i * 2 + 1]))).filter((q): q is [number, number] => !!q).map(([x, y]) => [Math.round(x), Math.round(y)] as const);
  return { dots, lines, knots };
}

/** The link preview: the star in its real sky, and what its light has to do with the day. */
export async function starCard(f: Found | null): Promise<ImageResponse> {
  const { width: w, height: h } = OG_SIZE, lime = "#D3F82B";
  const s = f?.star ?? { name: "", ra: 84, dec: 2, con: "Orion", ly: 0 }, { dots, lines: d } = skyArt({ ra: s.ra, dec: s.dec, fov: f ? 58 : 84, cx: 0.73, cy: 0.5 }, s.con, w, h);
  const X = w * 0.73, Y = h * 0.5;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#010202", fontFamily: "Inter", color: "#fff" }}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#f4ffcf" stopOpacity="0.95" /><stop offset="0.05" stopColor={lime} stopOpacity="0.55" /><stop offset="0.3" stopColor={lime} stopOpacity="0.13" /><stop offset="1" stopColor={lime} stopOpacity="0" /></radialGradient>
            <linearGradient id="l" x1="0" y1="0" x2="1" y2="0"><stop offset="0.12" stopColor="#010202" stopOpacity="0.92" /><stop offset="0.62" stopColor="#010202" stopOpacity="0" /></linearGradient>
          </defs>
          {d.map((l, i) => <path key={i} d={l.d} fill="none" stroke={l.own ? lime : "#fff"} strokeOpacity={l.own ? 0.7 : 0.14} strokeWidth={l.own ? 2 : 1.2} />)}
          {dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.c} fillOpacity={p.o} />)}
          {f ? <circle cx={X} cy={Y} r="270" fill="url(#g)" /> : null}
          {f ? <circle cx={X} cy={Y} r="92" fill="none" stroke={lime} strokeOpacity="0.4" strokeWidth="2" /> : null}
          {f ? <circle cx={X} cy={Y} r="8" fill="#fff" /> : null}
          <rect x="0" y="0" width={w} height={h} fill="url(#l)" />
        </svg>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 660, height: "100%", padding: "56px 0 52px 64px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontWeight: 600, fontSize: 28, color: lime }}>{f ? f.kind.card : "Find your star"}</div>
          <div style={{ display: "flex", marginTop: 12, fontFamily: "Inter Display", fontWeight: 700, fontSize: f && f.star.name.length <= 11 && f.way === "in" ? 96 : 62, lineHeight: 1.03, letterSpacing: -2.4, maxWidth: 590 }}>{f ? (f.way === "in" ? f.star.name : `On its way to ${f.star.name}`) : "One of these stars is yours"}</div>
          <div style={{ display: "flex", marginTop: 20, fontSize: 27, lineHeight: 1.35, color: "#D9DCE1", maxWidth: 500 }}>{f ? (f.way === "in" ? `Tonight's light from this star set out ${f.star.ly.toFixed(1)} years ago, around that day.` : `The light of that day reaches it around ${f.arrives}.`) : "The light reaching you tonight set out on a day that matters to you."}</div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 24, fontWeight: 600 }}>Which star is yours?</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
