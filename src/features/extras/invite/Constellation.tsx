"use client";
// The people who joined with your link, as a constellation around you. Real sign-ups only: the empty places are drawn as
// empty. It can be saved as a picture, which shows the figure and the number, never who the people are.
import Link from "next/link";
import { ImageDown } from "lucide-react";
import { BeingAvatar } from "@/components/ui/BeingAvatar";
import { brand, saveStory, text } from "@/features/share/story";
import type { Profile } from "@/lib/types";
import { MAX_STARS, spots } from "./constellation";

const W = 600, H = 380, X = (x: number) => W / 2 + x * W * 0.45, Y = (y: number) => H / 2 + y * H * 0.43;
const DUST = Array.from({ length: 70 }, (_, i) => ({ x: (i * 197.3) % W, y: (i * 88.7 + (i % 7) * 31) % H, r: i % 9 ? 0.7 : 1.3, o: 0.18 + (i % 6) / 12 }));

const picture = (count: number) => saveStory("my-constellation", (c, w, h) => {
  const all = spots(Math.min(count, MAX_STARS)), px = (x: number) => w / 2 + x * 440, py = (y: number) => 760 + y * 440;
  for (let i = 0; i < 260; i++) { c.globalAlpha = 0.15 + (i % 6) / 11; c.fillStyle = "#fff"; c.beginPath(); c.arc((i * 197.3) % w, (i * 331.7) % h, i % 9 ? 1.6 : 3, 0, 7); c.fill(); }
  c.strokeStyle = "#d3f82b"; c.lineWidth = 3; c.globalAlpha = 0.65; for (const s of all) { const f = all[s.from] ?? { x: 0, y: 0 }; c.beginPath(); c.moveTo(px(f.x), py(f.y)); c.lineTo(px(s.x), py(s.y)); c.stroke(); }
  const glow = (x: number, y: number, r: number, core: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(233,255,176,.9)"); g.addColorStop(0.2, "rgba(211,248,43,.35)"); g.addColorStop(1, "rgba(211,248,43,0)"); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, core, 0, 7); c.fill(); };
  all.forEach((s) => glow(px(s.x), py(s.y), 60, 9)); glow(px(0), py(0), 190, 20); c.globalAlpha = 1;
  brand(c, 72, 120);
  const y = text(c, "My constellation", 80, 1420, 920, 116, { display: true, lh: 1 });
  text(c, count === 1 ? "One person joined Alienbook with me. Be the next star." : `${count.toLocaleString("en-US")} people joined Alienbook with me. Be the next star.`, 80, y - 10, 900, 48, { color: "#e2e5ea", lh: 1.3 });
  text(c, "alienbook.io", 80, 1822, 900, 42, { weight: 700, color: "#d3f82b" });
});

export function Constellation({ me, beings, count }: { me: Profile | null; beings: Profile[]; count: number }) {
  const here = beings.slice(0, MAX_STARS).reverse(), all = spots(Math.max(here.length + 5, 7)), at = (i: number) => (i < 0 ? { x: 0, y: 0 } : all[i]);
  return (
    <section aria-label="Your constellation" className="relative overflow-hidden bg-[#010202] text-white">
      <div className="relative mx-auto w-full max-w-[640px]" style={{ aspectRatio: `${W} / ${H}` }}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="absolute inset-0 h-full w-full">
          <defs><radialGradient id="cs-g"><stop stopColor="#d3f82b" stopOpacity=".5" /><stop offset="1" stopColor="#d3f82b" stopOpacity="0" /></radialGradient></defs>
          {DUST.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#fff" opacity={d.o} />)}
          {all.map((s, i) => { const f = at(s.from), lit = i < here.length; return <line key={i} x1={X(f.x)} y1={Y(f.y)} x2={X(s.x)} y2={Y(s.y)} stroke={lit ? "#d3f82b" : "#fff"} strokeOpacity={lit ? 0.7 : 0.22} strokeWidth={lit ? 1.6 : 1} strokeDasharray={lit ? undefined : "3 6"} />; })}
          {all.slice(here.length).map((s, i) => <circle key={i} cx={X(s.x)} cy={Y(s.y)} r="9" fill="#010202" stroke="#fff" strokeOpacity=".45" strokeDasharray="3 4" />)}
          <circle cx={W / 2} cy={H / 2} r="95" fill="url(#cs-g)" />
        </svg>
        <span className="absolute h-10 w-10 sm:h-[54px] sm:w-[54px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full ring-[3px] ring-[#d3f82b]" style={{ left: "50%", top: "50%" }}>{me ? <BeingAvatar being={me} /> : null}</span>
        {here.map((b, i) => <Link key={b.id} href={`/profile/${b.handle}`} title={`@${b.handle}`} aria-label={`@${b.handle}`} className={`ab-in absolute ${here.length > 18 ? "h-5 w-5 sm:h-7 sm:w-7" : "h-6 w-6 sm:h-9 sm:w-9"} -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full ring-2 ring-[#d3f82b]/80 transition-shadow hover:ring-4`} style={{ left: `${(X(all[i].x) / W) * 100}%`, top: `${(Y(all[i].y) / H) * 100}%`, animationDelay: `${Math.min(i, 20) * 60}ms` }}><BeingAvatar being={b} /></Link>)}
      </div>
      <div className="relative px-5 pb-7 text-center">
        <h2 className="text-balance text-[clamp(30px,5vw,42px)] leading-[1.04]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.03em" }}>{count === 0 ? "Your constellation starts with one star." : count === 1 ? "Your first star is shining." : `${count.toLocaleString("en-US")} stars, and room for more.`}</h2>
        <p className="mx-auto mt-2 max-w-[440px] text-[16px] leading-6 text-white/80">Everyone who joins with your link becomes a star here. Send it to friends, family and anyone you miss.</p>
        {count > 0 ? <button type="button" onClick={() => void picture(count)} className="mt-4 inline-flex h-11 items-center gap-2 rounded-full border border-white/40 px-5 text-[15px] font-bold text-white transition-colors hover:bg-white/10"><ImageDown className="h-[18px] w-[18px]" strokeWidth={2} />Get the picture</button> : null}
      </div>
    </section>
  );
}
