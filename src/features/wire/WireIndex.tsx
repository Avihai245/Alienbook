import Link from "next/link";
import { anonServerClient } from "@/lib/supabase/server";
import { PagesRail } from "@/features/pages/PagesView";
import { NewsFront, SectionChips, type NewsStory } from "./NewsFront";
import { SECTION, SECTION_SLUGS, distinct, type SectionSlug } from "./sections";
import { isSoft } from "./soft";

// The news front page, rendered on the server: a lead, the newest story of every section, then a block per section.
// One page per section too (/wire/s/ai, /wire/s/business …), newest first.
export { SECTION_SLUGS, type SectionSlug };

type Row = { ref: string; title: string; summary: string | null; created_at: string };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

// Read from the database at most once a minute on each server, and waited for, so nobody is shown an old page.
let memo: { at: number; stories: Promise<NewsStory[]> } | null = null;
function load() {
  if (!memo || Date.now() - memo.at > 60_000) {
    const mine = { at: Date.now(), stories: read() };
    memo = mine;
    // An empty or failed read is not kept.
    mine.stories.then((s) => { if (!s.length && memo === mine) memo = null; }, () => { if (memo === mine) memo = null; });
  }
  return memo.stories;
}

async function read() {
  const sb = anonServerClient({ fresh: true });
  if (!sb) return [] as NewsStory[];
  const { data } = await sb.from("briefs").select("ref,title,summary,created_at").eq("kind", "wire").eq("status", "done").order("created_at", { ascending: false }).limit(400);
  const rows = (data ?? []) as Row[];
  const topic = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 80) {
    const ids = rows.slice(i, i + 80).map((r) => r.ref.slice(5));
    const { data: items } = await sb.from("wire_items").select("id,topic").in("id", ids);
    for (const it of (items ?? []) as { id: string; topic: string }[]) topic.set(it.id, it.topic);
  }
  return rows.filter((r) => !isSoft(r.title)).map((r): NewsStory => ({ id: r.ref.slice(5), title: r.title, summary: r.summary, topic: topic.get(r.ref.slice(5)) ?? "", at: r.created_at }));
}

export async function WireIndex({ section }: { section?: SectionSlug }) {
  const stories = distinct(await load());
  const today = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return (
    <main className="ab-page min-h-screen border-ab-line pb-10 md:border-x">
      <header className="px-4 pb-1 pt-5 md:px-5">
        <p className="text-[14px] leading-5 text-ab-muted">{today}</p>
        <div className="flex items-end justify-between gap-3">
          <h1 className="font-display text-[34px] font-extrabold leading-[40px] tracking-[-0.025em] text-ab-text">{section ? SECTION[section] : "News"}</h1>
          <Link href="/wire/today" className="mb-1 inline-flex h-10 shrink-0 items-center rounded-full bg-ab-accent px-4 text-[14px] font-bold text-ab-onaccent! hover:bg-ab-accent-hover">Today in 5 minutes</Link>
        </div>
        <p className="mt-1 text-[15px] leading-[22px] text-ab-text2">The world in plain words. Every story lists its sources. <Link href="/about/editorial" className="font-semibold text-ab-text! underline!">How we work</Link></p>
      </header>
      <div className="sticky top-[53px] z-20 border-b border-ab-line bg-ab-bg/85 backdrop-blur-xl md:top-0">
        <SectionChips have={new Set(stories.map((s) => s.topic))} active={section ?? null} hrefOf={(s) => (s ? `/wire/s/${s}` : "/wire")} />
      </div>
      <NewsFront stories={stories} section={section ?? null} when={day} limit={200} afterTop={<div className="border-t-8 border-ab-surf2"><PagesRail /></div>}
        more={(s) => <Link href={`/wire/s/${s}`} className="text-[15px] font-semibold text-ab-ink hover:underline">See all</Link>} />
    </main>
  );
}
