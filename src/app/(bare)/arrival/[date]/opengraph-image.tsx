import { ImageResponse } from "next/og";
import { arrivalFile, moonPath, readArrival } from "@/features/arrival/arrival";
import { Mark, OG_SIZE, OG_TYPE, loadFonts, ogCard } from "@/features/share/og";

export const alt = "An arrival file on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

export default async function Image({ params }: { params: { date: string } | Promise<{ date: string }> }) {
  const at = readArrival((await params).date);
  if (!at) return ogCard({ eyebrow: "Alienbook", title: "When did you arrive on Earth?" });
  const a = arrivalFile(at), lime = "#D3F82B";
  const specks = Array.from({ length: 90 }, (_, i) => ({ x: (i * 197.3) % 1200, y: (i * 88.7 + (i % 7) * 40) % 630, r: i % 8 ? 1 : 1.9, o: 0.2 + (i % 6) / 9 }));
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#010202", fontFamily: "Inter", color: "#fff" }}>
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: "absolute", left: 0, top: 0 }}>
          <defs>
            <radialGradient id="h" cx="50%" cy="50%" r="50%"><stop offset="0.52" stopColor={lime} stopOpacity="0.6" /><stop offset="0.7" stopColor="#7ee081" stopOpacity="0.16" /><stop offset="1" stopColor="#2dd4bf" stopOpacity="0" /></radialGradient>
            <radialGradient id="s" cx="40%" cy="35%" r="75%"><stop offset="0" stopColor="#fffdf0" /><stop offset="0.7" stopColor="#dfe3c8" /><stop offset="1" stopColor="#a9b08c" /></radialGradient>
          </defs>
          {specks.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#fff" fillOpacity={s.o} />)}
          <circle cx="905" cy="315" r="400" fill="url(#h)" /><circle cx="905" cy="315" r="208" fill="#0b0e08" stroke={lime} strokeOpacity="0.6" strokeWidth="2" />
          <g transform="translate(905 315)"><path d={moonPath(a.moon, 206)} fill="url(#s)" /></g>
        </svg>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: 640, height: "100%", padding: "56px 0 52px 64px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontWeight: 600, fontSize: 26, color: lime }}>Arrived {a.long}</div>
          <div style={{ display: "flex", marginTop: 12, fontFamily: "Inter Display", fontWeight: 700, fontSize: 62, lineHeight: 1.05, letterSpacing: -2, maxWidth: 540 }}>Under a {a.moon.name}</div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 28, color: "#D9DCE1" }}>{`${a.lit}% lit. When did you arrive?`}</div>
          <div style={{ display: "flex", marginTop: 6, fontSize: 24, color: "#A5ABB3" }}>alienbook.io/arrival</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
