"use client";
// Astrology on the landing page: the real sky of this minute as a turning chart. The chart's code is fetched only when
// the section comes near.
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

const Live = dynamic(() => import("@/features/astrology/LiveWheel").then((m) => m.LiveWheel), { ssr: false });
export function SkyRoom() {
  const box = useRef<HTMLDivElement>(null), [near, setNear] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "600px" }); if (box.current) io.observe(box.current); return () => io.disconnect(); }, []);
  return <div ref={box} className="mx-auto aspect-square w-full max-w-[600px]">{near ? <Live /> : null}</div>;
}
