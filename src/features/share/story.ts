"use client";
// A 1080×1920 picture for a phone's story or status, drawn on the device. On a phone it opens the share sheet with the
// picture in it; elsewhere it is saved as a file. Nothing is uploaded by us.
import { toast } from "@/components/ui/toast";

export const STORY = { w: 1080, h: 1920 };
const SAIRA = "Saira, Figtree, sans-serif";

export async function saveStory(name: string, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void | Promise<void>, share?: { text: string; url: string }) {
  try {
    await Promise.all(["500 90px Saira", "700 40px Figtree", "800 60px Figtree"].map((f) => document.fonts.load(f))).catch(() => undefined);
    const cv = document.createElement("canvas"); cv.width = STORY.w; cv.height = STORY.h;
    const c = cv.getContext("2d"); if (!c) throw new Error("no canvas");
    c.fillStyle = "#010202"; c.fillRect(0, 0, STORY.w, STORY.h);
    await draw(c, STORY.w, STORY.h);
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png")); if (!blob) throw new Error("no picture");
    const file = new File([blob], `${name}.png`, { type: "image/png" });
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], ...(share ? { text: `${share.text} ${share.url}` } : {}) }); return; }
      catch (e) { if ((e as DOMException)?.name === "AbortError") return; }
    }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    toast("Picture saved");
  } catch { toast.error("Couldn't make the picture"); }
}

/** Wrapped text from a baseline; returns where the next line would start. */
export function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, size: number, o: { weight?: number; color?: string; lh?: number; display?: boolean; align?: CanvasTextAlign } = {}): number {
  c.font = `${o.weight ?? 500} ${size}px ${o.display ? SAIRA : "Figtree, sans-serif"}`; c.fillStyle = o.color ?? "#fff"; c.textAlign = o.align ?? "left"; c.textBaseline = "alphabetic";
  let line = "";
  for (const w of s.split(" ")) { const next = line ? `${line} ${w}` : w; if (line && c.measureText(next).width > max) { c.fillText(line, x, y); y += size * (o.lh ?? 1.15); line = w; } else line = next; }
  c.fillText(line, x, y); return y + size * (o.lh ?? 1.15);
}
/** The mark and the name, as on the link previews. */
export function brand(c: CanvasRenderingContext2D, x: number, y: number, s = 1.5) {
  const lime = "#D3F82B", eye = (cx: number, a: number) => { c.save(); c.translate(cx, 29); c.rotate(a); c.beginPath(); c.ellipse(0, 0, 3.7, 6.1, 0, 0, 7); c.fill(); c.restore(); };
  c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = lime; c.beginPath(); c.arc(30, 28, 25, 0, 7); c.fill(); c.fill(new Path2D("M45 43 L57 59 L38 50 Z"));
  c.fillStyle = "#0a0a0a"; c.beginPath(); c.arc(30, 26.5, 17.5, 0, 7); c.fill(); c.fillStyle = lime; eye(23, -0.35); eye(37, 0.35);
  c.font = "800 38px Figtree, sans-serif"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText("A", 68, 30); const w = c.measureText("A").width; c.fillStyle = "#fff"; c.fillText("lienbook", 68 + w, 30); c.restore();
}
