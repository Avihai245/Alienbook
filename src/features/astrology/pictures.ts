"use client";
// Tall pictures for stories and statuses, drawn on the device: one sky, or two skies side by side.
import { brand, saveStory, text } from "@/features/share/story";
import { drawSky } from "@/features/star/draw";
import { siteUrl } from "@/lib/site";
import { skySlug, three, worlds, type Chart, type Three } from "./chart";
import { figure } from "./figure";
import { realOf, type Sign } from "./signs";
import type { Match } from "./readings";
import { drawZodiac } from "./SkyStage";

const LIME = "#d3f82b", GOLD = "#ffd25e";
export const skyUrl = (t: Three) => `${siteUrl()}/astrology/sky/${skySlug(t)}`;
export const bigThree = (t: Three) => [`Sun in ${t.sun.name}`, t.moon && `Moon in ${t.moon.name}`, t.rising && `${t.rising.name} rising`].filter(Boolean).join(", ");
export const differs = (t: Three) => t.real.key !== t.sun.key;
export const skyShare = (t: Three) => `${bigThree(t)}. ${differs(t) ? `But the real Sun was in ${t.real.name} that day.` : "And for once, the real sky agrees."} How do our skies fit?`;
const fade = (c: CanvasRenderingContext2D, w: number, h: number, from: number) => { const g = c.createLinearGradient(0, h * from, 0, h); g.addColorStop(0, "rgba(1,2,2,0)"); g.addColorStop(0.3, "rgba(1,2,2,.9)"); g.addColorStop(1, "#010202"); c.fillStyle = g; c.fillRect(0, h * from, w, h * (1 - from)); };

export const skyPicture = (ch: Chart) => { const t = three(ch); return saveStory(`my-sky-${t.sun.key}`, (c, w, h) => {
  const s = ch.places[0], v = { ra: s.ra, dec: s.dec, fov: 66, cx: 0.5, cy: 0.33 };
  drawSky(c, w, h, v, 1, { ra: s.ra, dec: s.dec, con: t.real.con, color: GOLD, show: 1, t: 1.4 }, 2.3); drawZodiac(c, w, h, v, ch.places, t.real.con, 1, 2.3);
  fade(c, w, h, 0.47); brand(c, 72, 120);
  let y = text(c, "My sign says", 80, 1170, 900, 44, { weight: 700, color: "#e2e5ea" });
  y = text(c, `${t.sun.name}.`, 80, y + 84, 920, 150, { display: true, lh: 1, color: t.sun.color });
  y = text(c, differs(t) ? "The real sky says" : "And the real sky agrees:", 80, y - 50, 900, 44, { weight: 700, color: "#e2e5ea" });
  y = text(c, `${t.real.name}.`, 80, y + 84, 920, 150, { display: true, lh: 1, color: LIME });
  const mars = worlds(ch.at).find((x) => x.key === "Mars")!.sign.name;
  text(c, [t.moon && `Moon in ${t.moon.name}`, t.rising && `${t.rising.name} rising`].filter(Boolean).join("  ·  "), 80, y - 48, 930, 42, { weight: 600, lh: 1.3 });
  text(c, `Born on Mars, I'd be ${mars}`, 80, y + 10, 930, 42, { weight: 600 });
  text(c, "What is yours?", 80, 1776, 900, 46, { weight: 800 }); text(c, "alienbook.io/astrology", 80, 1836, 900, 42, { weight: 700, color: LIME });
}, { text: skyShare(t), url: skyUrl(t) }); };

const drawFigure = (c: CanvasRenderingContext2D, s: Sign, x: number, y: number, size: number) => {
  const f = figure(realOf(s.key)!.con), k = size / 100; c.save(); c.translate(x, y); c.scale(k, k); c.strokeStyle = c.fillStyle = s.color; c.lineWidth = 1.2; c.globalAlpha = 0.65; c.stroke(new Path2D(f.d)); c.globalAlpha = 1;
  for (const [a, b] of f.dots) { c.beginPath(); c.arc(a, b, 2, 0, 7); c.fill(); } c.restore();
};
export const matchPicture = (a: Three, b: Three, m: Match) => saveStory(`our-skies-${a.sun.key}-${b.sun.key}`, (c, w, h) => {
  drawSky(c, w, h, { ra: 84, dec: 8, fov: 100, cx: 0.5, cy: 0.5 }, 1, null, 1.6); c.fillStyle = "rgba(1,2,2,.62)"; c.fillRect(0, 0, w, h); brand(c, 72, 120);
  drawFigure(c, a.sun, 90, 330, 400); drawFigure(c, b.sun, 590, 330, 400);
  text(c, a.sun.name, 290, 830, 460, 62, { display: true, align: "center" }); text(c, b.sun.name, 790, 830, 460, 62, { display: true, align: "center" });
  text(c, String(m.score), 540, 1240, 900, 380, { display: true, align: "center", color: LIME }); text(c, `${m.word}.`, 540, 1350, 940, 84, { display: true, align: "center" });
  text(c, m.lines[0].say, 540, 1450, 860, 44, { align: "center", color: "#e2e5ea", lh: 1.34 });
  text(c, "How do our skies fit?", 540, 1776, 900, 46, { weight: 800, align: "center" }); text(c, "alienbook.io/astrology", 540, 1836, 900, 42, { weight: 700, color: LIME, align: "center" });
}, { text: `Our skies: ${m.score}. ${m.word}.`, url: skyUrl(a) });
