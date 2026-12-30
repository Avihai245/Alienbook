import "server-only";
// The picture a link shows when it is pasted into X, WhatsApp, Telegram, iMessage or Slack: the headline on black,
// a lime horizon under a perspective grid (the sign-in screen's language), the mark, and how the piece was made.
// Rendered by next/og at request time and cached with the page. Fonts: Inter (SIL OFL 1.1), Latin subset, in
// src/assets/og.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

type Font = { name: string; data: Buffer; weight: 400 | 600 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;
export function loadFonts(): Promise<Font[]> {
  if (!fonts) {
    const dir = join(process.cwd(), "src/assets/og");
    fonts = Promise.all([
      readFile(join(dir, "Inter-Regular.ttf")).then((data) => ({ name: "Inter", data, weight: 400 as const, style: "normal" as const })),
      readFile(join(dir, "Inter-SemiBold.ttf")).then((data) => ({ name: "Inter", data, weight: 600 as const, style: "normal" as const })),
      readFile(join(dir, "InterDisplay-Bold.ttf")).then((data) => ({ name: "Inter Display", data, weight: 700 as const, style: "normal" as const })),
    ]).catch((e) => { fonts = null; throw e; });
  }
  return fonts;
}

const clip = (s: string, n: number) => { const t = s.replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1).replace(/[\s,;:.-]+\S*$/, "")}…` : t; };

export type Card = { eyebrow: string; title: string; summary?: string | null; footer?: string };

/** Logo and name, as every share card carries them. */
export function Mark() {
  const lime = "#D3F82B";
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <svg width="52" height="52" viewBox="0 0 64 64">
        <circle cx="30" cy="28" r="25" fill={lime} />
        <path d="M45 43 L57 59 L38 50 Z" fill={lime} />
        <circle cx="30" cy="26.5" r="17.5" fill="#0a0a0a" />
        <ellipse cx="23" cy="29" rx="3.7" ry="6.1" fill={lime} transform="rotate(-20 23 29)" />
        <ellipse cx="37" cy="29" rx="3.7" ry="6.1" fill={lime} transform="rotate(20 37 29)" />
      </svg>
      <div style={{ display: "flex", marginLeft: 16, fontFamily: "Inter Display", fontWeight: 700, fontSize: 34, letterSpacing: -0.5 }}>
        <span style={{ color: lime }}>A</span><span>lienbook</span>
      </div>
    </div>
  );
}

/** A 1200×630 share card. */
export async function ogCard({ eyebrow, title, summary, footer }: Card): Promise<ImageResponse> {
  const t = clip(title, 140);
  const size = t.length <= 50 ? 72 : t.length <= 90 ? 60 : 50;
  const lime = "#D3F82B";
  // The perspective grid: rays from a vanishing point on the horizon, and horizontal lines that close up towards it.
  const vx = 860, hy = 430;
  const rays = Array.from({ length: 17 }, (_, i) => -1600 + i * 300);
  const rows = [6, 16, 30, 50, 78, 118, 175];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#05070A", fontFamily: "Inter", color: "#fff" }}>
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <radialGradient id="glow" cx="72%" cy="100%" r="60%">
              <stop offset="0%" stopColor={lime} stopOpacity="0.55" />
              <stop offset="45%" stopColor={lime} stopOpacity="0.12" />
              <stop offset="100%" stopColor={lime} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#05070A" stopOpacity="1" />
              <stop offset="100%" stopColor="#05070A" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="1200" height="630" fill="url(#glow)" />
          {rays.map((x) => <line key={x} x1={vx} y1={hy} x2={vx + x} y2={630} stroke={lime} strokeOpacity="0.16" strokeWidth="1.2" />)}
          {rows.map((d) => <line key={d} x1="0" y1={hy + d} x2="1200" y2={hy + d} stroke={lime} strokeOpacity="0.14" strokeWidth="1.2" />)}
          <rect x="0" y={hy - 2} width="1200" height="60" fill="url(#fade)" />
          <circle cx="1030" cy="1240" r="840" fill="none" stroke={lime} strokeOpacity="0.85" strokeWidth="2.5" />
          <circle cx="1030" cy="1240" r="852" fill="none" stroke={lime} strokeOpacity="0.18" strokeWidth="10" />
        </svg>

        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "56px 64px" }}>
          <Mark />

          <div style={{ display: "flex", marginTop: 44, fontWeight: 600, fontSize: 22, letterSpacing: 3, color: lime, textTransform: "uppercase" }}>{clip(eyebrow, 70)}</div>
          <div style={{ display: "flex", marginTop: 16, maxWidth: 1050, fontFamily: "Inter Display", fontWeight: 700, fontSize: size, lineHeight: 1.08, letterSpacing: -1.2 }}>{t}</div>
          {summary ? <div style={{ display: "flex", marginTop: 20, maxWidth: 900, fontSize: 27, lineHeight: 1.35, color: "#B4B8BF" }}>{clip(summary, t.length > 90 ? 110 : 160)}</div> : null}

          <div style={{ display: "flex", marginTop: "auto", alignItems: "center", fontSize: 22, color: "#D9DCE1" }}>
            <span style={{ fontWeight: 600 }}>alienbook.io</span>
            {footer ? <span style={{ marginLeft: 18, color: "#8A9099" }}>{clip(footer, 80)}</span> : null}
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
