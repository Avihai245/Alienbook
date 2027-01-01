import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { Mark, OG_SIZE, OG_TYPE, loadFonts } from "@/features/share/og";
import { TRACKS, trackById } from "@/features/creative/sound-engine";

export const alt = "A sound on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
// Made once, when the site is built.
export const dynamic = "force-static", dynamicParams = false;
export const generateStaticParams = () => TRACKS.map((t) => ({ id: t.id }));

export default async function Image({ params }: { params: { id: string } | Promise<{ id: string }> }) {
  const t = trackById((await params).id)!;
  const art = await readFile(join(process.cwd(), "public/sound/full", `${t.id}.webp`)).then((b) => sharp(b).extract({ left: 0, top: 210, width: 1016, height: 533 }).resize(1200, 630).jpeg({ quality: 82 }).toBuffer());
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#010202", fontFamily: "Inter", color: "#fff" }}>
        <img src={`data:image/jpeg;base64,${art.toString("base64")}`} alt="" width={1200} height={630} style={{ position: "absolute", left: 0, top: 0 }} />
        <div style={{ position: "absolute", display: "flex", left: 0, top: 0, width: 1200, height: 630, background: "linear-gradient(0deg, rgba(1,2,2,.88) 0%, rgba(1,2,2,.15) 62%, rgba(1,2,2,.35) 100%)" }} />
        <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "52px 64px 50px" }}>
          <Mark />
          <div style={{ display: "flex", marginTop: "auto", fontFamily: "Inter Display", fontWeight: 700, fontSize: t.title.length <= 20 ? 92 : 68, lineHeight: 1.02, letterSpacing: -2.6 }}>{t.title}</div>
          <div style={{ display: "flex", marginTop: 16, fontSize: 30, color: "#E2E5EA" }}>Press play and close your eyes.</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
