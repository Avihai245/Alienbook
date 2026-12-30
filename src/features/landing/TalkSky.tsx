"use client";
// What conversation looks like here: a question comes up, and people come to it. The questions are openers of ours, not
// posts by anyone, and the lights stand for people in general, not for a count of members.
import { useEffect, useRef, useState } from "react";
import { reducedMotion, useCanvasLoop } from "@/features/brand/useCanvasLoop";

const ASK: { q: string; at: string }[] = [
  { q: "Have you ever dreamed something before it happened?", at: "left-[4%] top-[5%] md:left-[6%] md:top-[9%]" },
  { q: "What did the ancients know that we forgot?", at: "right-[4%] top-[25%] md:right-[7%] md:top-[15%]" },
  { q: "Why does one song give me chills?", at: "left-[4%] top-[45%] md:left-[30%] md:top-[43%]" },
  { q: "Are we alone?", at: "right-[6%] top-[63%] md:right-[9%] md:top-[56%]" },
  { q: "What is consciousness, really?", at: "left-[6%] top-[80%] md:left-[5%] md:top-[73%]" },
];
const HOLD = 4.4;                                   // seconds a question stays in the light
type Mote = { x: number; y: number; vx: number; vy: number; r: number; s: number };

export function TalkSky() {
  const cv = useRef<HTMLCanvasElement>(null), bubbles = useRef<(HTMLLIElement | null)[]>([]), motes = useRef<Mote[]>([]), shown = useRef(0);
  const [now, setNow] = useState(0), [calm, setCalm] = useState(false);
  useEffect(() => { setCalm(reducedMotion()); }, []);

  useCanvasLoop(cv, (c, w, h, t, still) => {
    const i = still ? 0 : Math.floor(t / HOLD) % ASK.length, age = still ? HOLD : t % HOLD;
    if (i !== shown.current) { shown.current = i; setNow(i); }
    if (!motes.current.length) motes.current = Array.from({ length: w < 700 ? 60 : 120 }, (_, n) => ({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, r: 1.5 + Math.random() * 2.2, s: n * 2.4 }));
    const b = bubbles.current[i]; if (!b) return;
    const bw = b.offsetWidth / 2, bh = b.offsetHeight / 2, bx = b.offsetLeft + bw, by = b.offsetTop + bh;
    // The nearest lights gather round the question; the others drift.
    const near = motes.current.map((m, n) => ({ n, d: Math.hypot(m.x - bx, m.y - by) })).sort((p, q) => p.d - q.d).slice(0, w < 700 ? 16 : 26).map((p) => p.n).sort((p, q) => p - q);
    motes.current.forEach((m, n) => {
      const seat = near.indexOf(n);
      if (seat >= 0) {
        const a = (seat / near.length) * Math.PI * 2 + t * 0.1, out = 26 + (n % 5) * 13;
        const tx = bx + Math.cos(a) * (bw + out), ty = by + Math.sin(a) * (bh + out);
        if (still) { m.x = tx; m.y = ty; } else { m.vx += (tx - m.x) * 0.0035; m.vy += (ty - m.y) * 0.0035; }
        const lit = Math.min(1, Math.max(0, age / 1.2)) * Math.max(0, 1 - Math.hypot(tx - m.x, ty - m.y) / 260);
        const ex = Math.max(bx - bw + 14, Math.min(bx + bw - 14, m.x)), ey = Math.max(by - bh, Math.min(by + bh, m.y));
        c.globalAlpha = lit * 0.55; c.strokeStyle = "#d3f82b"; c.lineWidth = 1; c.beginPath(); c.moveTo(m.x, m.y); c.lineTo(ex, ey); c.stroke();
      } else if (!still) { m.vx += Math.cos(m.s + t * 0.3) * 0.012; m.vy += Math.sin(m.s * 1.3 + t * 0.24) * 0.012; }
      if (!still) { m.vx *= 0.93; m.vy *= 0.93; m.x += m.vx; m.y += m.vy; }
      if (m.x < -20) m.x = w + 20; else if (m.x > w + 20) m.x = -20;
      if (m.y < -20) m.y = h + 20; else if (m.y > h + 20) m.y = -20;
      c.globalAlpha = seat >= 0 ? 1 : 0.4; c.fillStyle = seat >= 0 ? "#d3f82b" : "#ffffff"; c.shadowColor = "#d3f82b"; c.shadowBlur = seat >= 0 ? 12 : 0;
      c.beginPath(); c.arc(m.x, m.y, m.r + (seat >= 0 ? 1.2 : 0), 0, 7); c.fill(); c.shadowBlur = 0;
    });
    c.globalAlpha = 1;
  }, calm);

  return (
    <div className="relative h-[620px] md:h-[560px]">
      <canvas ref={cv} aria-hidden className="absolute inset-0 h-full w-full" />
      <ul aria-label="Questions to start with">
        {ASK.map((a, i) => (
          <li key={a.q} ref={(e) => { bubbles.current[i] = e; }} className={`absolute max-w-[270px] rounded-[26px] rounded-bl-[6px] border px-5 py-3.5 text-balance text-[18px] font-semibold leading-6 transition-[background-color,color,border-color,box-shadow] duration-700 md:max-w-[380px] md:px-7 md:py-5 md:text-[25px] md:leading-8 ${a.at} ${now === i ? "border-[#d3f82b] bg-[#d3f82b] text-black shadow-[0_0_70px_rgba(211,248,43,.35)]" : "border-white/25 bg-[#070a07] text-white/80"}`}>{a.q}</li>
        ))}
      </ul>
    </div>
  );
}
