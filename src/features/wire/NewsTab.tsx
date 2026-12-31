"use client";
// News inside Home and Explore: the same front page as /wire, with the sections as buttons, so nobody leaves the feed.
import Link from "next/link";
import { Landmark } from "lucide-react";
import { useMemo, useRef } from "react";
import { PlateTile } from "@/components/ui/PlateTile";
import { useHappening } from "@/features/trends/useHappening";
import { formatRelative, useNow } from "@/lib/useNow";
import { NewsFront, SectionChips } from "./NewsFront";
import { isSoft } from "./soft";
import { distinct, type SectionSlug } from "./sections";

export function NewsTab({ section, onSection }: { section: SectionSlug | null; onSection: (s: SectionSlug | null) => void }) {
  const h = useHappening();
  const now = useNow();
  const top = useRef<HTMLDivElement>(null);
  const pick = (s: SectionSlug | null) => {
    onSection(s);
    // A section opened from further down starts at its first story, below the sticky header.
    const el = top.current;
    if (el && el.getBoundingClientRect().top < 0) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 120 });
  };
  const stories = useMemo(() => distinct((h?.stories ?? []).filter((s) => !isSoft(s.title))), [h]);
  return (
    <div ref={top}>
      <SectionChips have={new Set(stories.map((s) => s.topic))} active={section} onPick={pick} />
      {section === "disclosure" ? (
        <Link href="/atlas/tracker" className="flex items-center gap-3 border-y border-ab-line px-4 py-3 transition-colors hover:bg-ab-text/[0.03] md:px-5">
          <PlateTile icon={Landmark} size={44} />
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold leading-5 text-ab-text">Disclosure Tracker</span><span className="block text-[13px] leading-4 text-ab-muted">Every government UFO program, worldwide, with its source</span></span>
        </Link>
      ) : null}
      {!h ? (
        <div aria-hidden className="px-4 pt-4 md:px-5"><div className="ab-skeleton aspect-[16/9] rounded-[18px]" /><div className="ab-skeleton mt-4 h-7 w-5/6 rounded" />{[0, 1, 2].map((i) => <div key={i} className="mt-6 flex gap-3"><div className="flex-1"><div className="ab-skeleton h-3 w-1/3 rounded" /><div className="ab-skeleton mt-2 h-5 w-full rounded" /></div><div className="ab-skeleton h-[84px] w-[84px] rounded-xl" /></div>)}</div>
      ) : <NewsFront stories={stories} section={section} when={(iso) => formatRelative(iso, now)} more={(s) => <button type="button" onClick={() => pick(s)} className="text-[15px] font-semibold text-ab-ink hover:underline">See all</button>} />}
      <Link href={section ? `/wire/s/${section}` : "/wire/today"} className="block border-t border-ab-line px-4 py-4 text-[15px] font-semibold text-ab-ink hover:bg-ab-text/[0.03] md:px-5">{section ? "Every story in this section" : "Read today's edition, about 5 minutes"}</Link>
    </div>
  );
}
