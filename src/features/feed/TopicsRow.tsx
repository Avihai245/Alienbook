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
    <div className="border-b border-ab-line py-3">
      <div className="flex items-baseline justify-between px-4">
        <h2 className="text-[15px] font-bold text-ab-text">Topics for you</h2>
        <span className="text-[12px] text-ab-muted">Tap a topic to tune in</span>
      </div>
      <div className="ab-noscroll ab-fade-x mt-2 flex gap-2 overflow-x-auto px-4">
        {topics.map((t) => (
          <Link key={t.label} href={t.href} className="shrink-0 rounded-full border border-ab-line2 px-3.5 py-1.5 text-[14px] font-bold text-ab-text transition-colors hover:border-ab-accent">+ {t.label}</Link>
        ))}
      </div>
    </div>
  );
}
