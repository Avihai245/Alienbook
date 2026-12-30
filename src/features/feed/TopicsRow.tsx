"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getTrending } from "@/lib/api";

// "Topics for you" (design S:5728): real trending hashtags, falling back to the five Frequency categories.
export function TopicsRow() {
  const [topics, setTopics] = useState<{ label: string; href: string }[] | null>(null);
  useEffect(() => {
    getTrending(168).then((t) => {
      const tags = t.hashtags.slice(0, 10).map((h) => ({ label: "#" + h.tag, href: `/explore?q=${encodeURIComponent("#" + h.tag)}` }));
      const freqs = ["StarMessage", "Mission", "Activation", "EarthReport", "CosmicArt"].map((f) => ({ label: f.replace(/([a-z])([A-Z])/g, "$1 $2"), href: `/explore?frequency=${f}` }));
      setTopics(tags.length >= 3 ? tags : [...tags, ...freqs]);
    }).catch(() => setTopics([]));
  }, []);
  if (!topics?.length) return null;
  return (
    <div className="ab-card !px-0">
      <div className="flex items-baseline justify-between px-4">
        <h2 className="text-[20px] font-extrabold tracking-[-0.01em] text-ab-text">Topics for you</h2>
        
      </div>
      <div className="ab-noscroll ab-fade-x mt-3 flex gap-2 overflow-x-auto px-4">
        {topics.map((t) => (
          <Link key={t.label} href={t.href} className="flex h-10 shrink-0 items-center rounded-full bg-ab-surf2 px-4 text-[15px] font-semibold text-ab-text transition-colors hover:bg-ab-line">{t.label}</Link>
        ))}
      </div>
    </div>
  );
}
