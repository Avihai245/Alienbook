"use client";
// Everything on Alienbook, in orbit around the mark. Point at a planet (or just wait) and the middle says what it is.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Gamepad2, GraduationCap, Home, Landmark, Mail, MoonStar, Newspaper, Sparkles, Users, type LucideIcon } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { reducedMotion } from "@/features/brand/useCanvasLoop";

const PLACES: { name: string; say: string; href: string; icon: LucideIcon | "ali" }[] = [
  { name: "Feed", say: "Share your day. See your friends' day.", href: "/feed", icon: Home },
  { name: "Communities", say: "Join one, or start your own.", href: "/communities", icon: Users },
  { name: "Messages", say: "Private and end-to-end encrypted.", href: "/messages", icon: Mail },
  { name: "Karma", say: "You rise by what you give.", href: "/karma", icon: Sparkles },
  { name: "News", say: "What is happening, with its sources.", href: "/wire", icon: Newspaper },
  { name: "The Record", say: "What is documented, told and handed down.", href: "/atlas", icon: Landmark },
  { name: "Learn", say: "Short lessons on our history and our sky.", href: "/learn", icon: GraduationCap },
  { name: "Ali", say: "An AI guide you can ask anything.", href: "/ali", icon: "ali" },
  { name: "Sound", say: "For meditation, rest and focus.", href: "/sound", icon: AudioLines },
  { name: "Games", say: "For memory, focus and reflexes.", href: "/games", icon: Gamepad2 },
  { name: "Astrology", say: "Your sign, and your real sky.", href: "/astrology", icon: MoonStar },
];

export function AllHere() {
  const box = useRef<HTMLDivElement>(null), nodes = useRef<(HTMLAnchorElement | null)[]>([]), held = useRef(-1);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const still = reducedMotion(); let raf = 0, a = 0, last = 0, seen = false, shown = -1;
    const place = () => {
      const w = el.clientWidth, h = el.clientHeight, rx = w / 2 - 52, ry = h / 2 - 56; let best = 0, front = -2;
      nodes.current.forEach((n, i) => {
        if (!n) return;
        const q = a + (i / PLACES.length) * Math.PI * 2, y = Math.sin(q), deep = (y + 1) / 2;
        n.style.transform = `translate(-50%,-50%) translate(${(w / 2 + Math.cos(q) * rx).toFixed(1)}px,${(h / 2 + y * ry).toFixed(1)}px) scale(${(0.78 + deep * 0.34).toFixed(3)})`;
        n.style.opacity = (0.62 + deep * 0.38).toFixed(3); n.style.zIndex = String(Math.round(deep * 10));
        if (y > front) { front = y; best = i; }
      });
      const pick = held.current >= 0 ? held.current : best;
      if (pick !== shown) { shown = pick; setNow(pick); }
    };
    const tick = (t: number) => { const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; if (held.current < 0) a += dt * 0.17; place(); raf = requestAnimationFrame(tick); };
    const run = () => { cancelAnimationFrame(raf); last = 0; if (still) place(); else if (seen && !document.hidden) raf = requestAnimationFrame(tick); };
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }); io.observe(el);
    document.addEventListener("visibilitychange", run);
    if (still) nodes.current.forEach((n, i) => n?.addEventListener("focus", () => setNow(i)));
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", run); };
  }, []);
  const hold = (i: number) => { held.current = i; if (i >= 0) setNow(i); };
  return (
    <div ref={box} className="relative mx-auto h-[660px] w-full max-w-[1120px] md:h-[520px]">
      <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="45" ry="39.5" fill="none" stroke="#d3f82b" strokeOpacity=".28" vectorEffect="non-scaling-stroke" /><ellipse cx="50" cy="50" rx="31" ry="27" fill="none" stroke="#fff" strokeOpacity=".1" vectorEffect="non-scaling-stroke" /></svg>
      <div aria-hidden className="absolute left-1/2 top-1/2 h-[340px] w-[340px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ background: "radial-gradient(circle, rgba(211,248,43,.2), transparent 66%)" }} />
      <div className="pointer-events-none absolute left-1/2 top-1/2 w-[190px] -translate-x-1/2 -translate-y-1/2 text-center md:w-[330px]">
        <p key={now} className="ab-say text-[30px] leading-8 text-white md:text-[46px] md:leading-[48px]" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500, letterSpacing: "-.03em" }}>{PLACES[now].name}</p>
        <p key={`s${now}`} className="ab-say mt-2 text-[16px] leading-[23px] text-white/85 md:text-[18px] md:leading-[26px]">{PLACES[now].say}</p>
      </div>
      {PLACES.map((p, i) => (
        <Link key={p.href} href={p.href} ref={(e) => { nodes.current[i] = e; }} onPointerEnter={(e) => { if (e.pointerType === "mouse") hold(i); }} onPointerLeave={() => hold(-1)} onFocus={() => hold(i)} onBlur={() => hold(-1)}
          className="group absolute left-0 top-0 flex w-[104px] flex-col items-center gap-1.5 text-white hover:text-white">
          <span className={`flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 transition-colors duration-300 md:h-[72px] md:w-[72px] ${now === i ? "border-[#d3f82b] bg-[#d3f82b] text-black" : "border-[#d3f82b]/60 bg-[#070a07] text-[#d3f82b]"}`}>{p.icon === "ali" ? <span className={now === i ? "rounded-full bg-black p-1.5" : ""}><AliGlyph size={26} still /></span> : <p.icon className="h-7 w-7" strokeWidth={1.75} />}</span>
          <span className="text-[13px] font-bold leading-4 md:text-[14px] md:leading-[18px]">{p.name}</span>
        </Link>
      ))}
    </div>
  );
}
