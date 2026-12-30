"use client";
// A Wire story on Alienbook: our own full brief of the story (written from public reporting, in our words), the
// conversation about it here, and related stories. The publisher stays credited as a source at the end.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { BriefArticle, BriefPending } from "@/features/briefs/BriefArticle";
import { fetchBrief, fetchBriefSummaries, type Brief } from "@/features/briefs/brief";
import { siteUrl } from "@/lib/site";
import { BackHeader } from "@/features/thread/PostDetail";
import { TransmissionCard } from "@/features/posts/TransmissionCard";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { supabase } from "@/lib/supabase/client";
import { search } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { StoryFigure, StoryPhoto } from "./StoryPhoto";
import { SECTION } from "./sections";
import { ShareButton } from "@/features/share/ShareButton";
import type { Post } from "@/lib/types";

type Item = { id: string; url: string; title: string; source: string; topic: string; published_at: string };
const STOP = new Set(["the", "and", "for", "with", "from", "that", "this", "are", "was", "has", "have", "its", "new", "says", "after", "over", "into", "about", "what", "will", "could"]);
const keywords = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)).slice(0, 3).join(" ");

/** A headline for an article whose Wire item has been pruned: the article carries its own title and section. */
function fromBrief(id: string, b: Brief): Item {
  return { id, url: b.source_url ?? "", title: b.title, source: b.source_name ?? "", topic: "", published_at: b.updated_at };
}

export function WireTopic({ id, initialItem, initialBrief }: { id: string; initialItem?: Item | null; initialBrief?: Brief | null }) {
  const { user } = useAuth();
  const router = useRouter();
  const seeded = initialItem ?? (initialBrief ? fromBrief(id, initialBrief) : undefined);
  const [item, setItem] = useState<Item | null | undefined>(seeded);
  const [more, setMore] = useState<Item[]>([]);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [brief, setBrief] = useState<Brief | null | undefined>(initialBrief === undefined ? undefined : initialBrief);
  const [sums, setSums] = useState<Record<string, string>>({});
  useEffect(() => {
    let on = true;
    (async () => {
      if (!/^[0-9a-f-]{36}$/.test(id)) { setItem(null); return; }
      // The server already rendered the headline and the article; only fetch what it did not send.
      let data: Item | null = seeded ?? null;
      if (!data) {
        const r = await supabase().from("wire_items").select("id,url,title,source,topic,published_at").eq("id", id).maybeSingle();
        data = (r.data as Item) ?? null;
        if (!data) { const b = await fetchBrief(`wire:${id}`).catch(() => null); if (b) { data = fromBrief(id, b); setBrief(b); } }
        if (!on) return;
        setItem(data);
      }
      if (!data) return;
      const [rel, found, b] = await Promise.all([
        supabase().from("wire_items").select("id,url,title,source,topic,published_at").eq("topic", data.topic).neq("id", id).order("published_at", { ascending: false }).limit(6),
        search(keywords(data.title) || data.title.slice(0, 40), "posts", 10).catch(() => null),
        initialBrief !== undefined ? Promise.resolve(initialBrief) : fetchBrief(`wire:${id}`).catch(() => null),
      ]);
      if (!on) return;
      setBrief(b);
      setMore((rel.data ?? []) as Item[]);
      fetchBriefSummaries(((rel.data ?? []) as Item[]).map((m) => `wire:${m.id}`)).then((x) => on && setSums(x)).catch(() => {});
      setPosts(found?.posts ?? []);
    })();
    return () => { on = false; };
    // The server's first render is fixed for this id; only the id changes what to load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (item === undefined) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="On the Wire" /><div className="space-y-3 p-4"><div className="ab-skeleton h-24 rounded-2xl" /><div className="ab-skeleton h-40 rounded-2xl" /></div></main>;
  if (!item) return <main className="min-h-screen border-ab-line md:border-x"><BackHeader title="On the Wire" /><EmptyState title="We couldn’t find this story" body="It may have been removed because it was off-topic." action="See what’s on the Wire now" href="/wire" /></main>;
  const here = `${siteUrl()}/wire/${item.id}`;
  const discuss = () => (user ? compose.open({ text: `${item.title}\n${here}\n\n` }) : router.push(`/auth?next=/wire/${item.id}`));
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <BackHeader title="The Wire" sub="Alienbook Newsroom" />
      <section className="border-b border-ab-line px-5 py-6 md:px-8">
        <p className="text-[12px] font-bold uppercase tracking-[0.18em] text-ab-ink">{SECTION[item.topic] ?? (item.topic || "The Wire")} · {formatRelative(item.published_at)}</p>
        <h1 className="mt-2 text-[26px] font-black leading-8 text-ab-text md:text-[30px] md:leading-9">{item.title}</h1>
        <p className="mt-2 text-[14px] text-ab-muted">By the Alienbook Newsroom, from reporting worldwide. Sources at the end.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={discuss} className="inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent"><MessageSquarePlus className="h-5 w-5" />Discuss on Alienbook</button>
          <ShareButton url={here} text={item.title} />
        </div>
      </section>
      <StoryFigure title={item.title} body={brief?.summary} topic={item.topic} id={item.id} />
      <section className="border-b border-ab-line pt-6">
        {brief === undefined ? <div className="space-y-3 px-5 pb-6 md:px-8"><div className="ab-skeleton h-6 w-3/4 rounded" /><div className="ab-skeleton h-40 rounded-2xl" /></div>
          : brief ? <BriefArticle brief={brief} discussText={`${brief.question ?? item.title}\n${here}\n\n`} discussNext={`/wire/${item.id}`} />
          : <BriefPending />}
      </section>
      <section>
        <h2 className="px-5 pb-1 pt-5 text-[18px] font-extrabold text-ab-text md:px-8">What people are saying</h2>
        {posts === null ? <div className="p-4"><div className="ab-skeleton h-24 rounded-2xl" /></div>
          : posts.length ? posts.map((p) => <TransmissionCard key={p.id} post={p} />)
          : <p className="px-5 pb-6 pt-2 text-[15px] text-ab-muted md:px-8">No one has posted about this yet. Start the conversation.</p>}
      </section>
      {more.length ? (
        <section className="border-t border-ab-line px-5 py-5 md:px-8">
          <h2 className="text-[18px] font-extrabold text-ab-text">More on the Wire</h2>
          <ul className="mt-2 divide-y divide-ab-line">{more.map((m) => (
            <li key={m.id}><Link href={`/wire/${m.id}`} className="flex gap-3 py-3 hover:bg-ab-text/[0.03]"><span className="min-w-0 flex-1"><span className="block text-[12px] text-ab-muted">{SECTION[m.topic] ?? "Newsroom"} · {formatRelative(m.published_at)}</span><span className="block text-[15px] font-bold leading-5 text-ab-text">{m.title}</span>{sums[`wire:${m.id}`] ? <span className="mt-0.5 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{sums[`wire:${m.id}`]}</span> : null}</span><StoryPhoto title={m.title} body={sums[`wire:${m.id}`]} topic={m.topic} id={m.id} /></Link></li>
          ))}</ul>
        </section>
      ) : null}
    </main>
  );
}
