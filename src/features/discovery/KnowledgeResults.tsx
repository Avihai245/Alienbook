"use client";
// Search over everything the newsroom has written: Wire briefs, Record cases and timeline entries, and lessons.
// Reads finished briefs directly (they are public) with Postgres full-text search on briefs.search.
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { RowsSkeleton } from "./ui";

type Hit = { ref: string; kind: string; title: string; summary: string | null };

/** The page a brief lives on, from its ref (wire:<id>, archive:<id>, timeline:<slug>, lesson:<channel>:<n>). */
export function briefHref(ref: string): string {
  const [kind, a, b] = ref.split(":");
  if (kind === "wire") return `/wire/${a}`;
  if (kind === "archive") return `/atlas/archive/${a}`;
  if (kind === "timeline") return `/atlas/timeline/${ref.slice("timeline:".length)}`;
  if (kind === "lesson") return `/channels/${a}/db-${b}`;
  return "/wire";
}
const KIND: Record<string, string> = { wire: "The Wire", archive: "The Record · Case", timeline: "The Record · Timeline", lesson: "Learn · Lesson" };

export function useKnowledgeSearch(q: string, limit: number) {
  const [state, setState] = useState<{ key: string; hits: Hit[]; loading: boolean }>({ key: "", hits: [], loading: false });
  const key = `${limit}:${q}`;
  useEffect(() => {
    const term = q.replace(/^#/, "").trim();
    if (term.length === 1) { setState({ key, hits: [], loading: false }); return; }
    let alive = true;
    setState((s) => ({ ...s, key, loading: true }));
    // No search words: the newest pieces, so the tab is a way into everything we have written.
    const base = supabase().from("briefs").select("ref,kind,title,summary").eq("status", "done");
    Promise.resolve((term ? base.textSearch("search", term, { type: "websearch", config: "english" }) : base.order("created_at", { ascending: false })).limit(limit))
      .then(({ data }) => { if (alive) setState({ key, hits: (data as Hit[]) ?? [], loading: false }); }, () => { if (alive) setState({ key, hits: [], loading: false }); });
    return () => { alive = false; };
  }, [q, limit, key]);
  return state.key === key ? state : { key, hits: [] as Hit[], loading: true };
}

export function KnowledgeRows({ hits }: { hits: Hit[] }) {
  return (
    <ul>
      {hits.map((h) => (
        <li key={h.ref} className="border-b border-ab-line">
          <Link href={briefHref(h.ref)} className="block px-4 py-3 transition-colors hover:bg-ab-text/[0.03]">
            <span className="block font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-ab-muted">{KIND[h.kind] ?? "Alienbook"}</span>
            <span className="mt-1 block text-[16px] font-bold leading-[21px] text-ab-text">{h.title}</span>
            {h.summary ? <span className="mt-1 line-clamp-2 block text-[14px] leading-5 text-ab-muted">{h.summary}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The Articles tab: every matching piece. */
export function KnowledgeResults({ q }: { q: string }) {
  const r = useKnowledgeSearch(q, 40);
  if (r.loading) return <RowsSkeleton />;
  if (!r.hits.length) return <p className="px-4 py-8 text-center text-[15px] text-ab-muted">{q ? <>No articles match “{q}”. Try a place, a program or a year.</> : "No articles yet."}</p>;
  return <KnowledgeRows hits={r.hits} />;
}

/** The top of the Top tab: the best few articles, then a link to all of them. */
export function KnowledgePreview({ q }: { q: string }) {
  const r = useKnowledgeSearch(q, 4);
  if (!q || r.loading || !r.hits.length) return null;
  return (
    <div className="border-b border-ab-line">
      <p className="px-4 pb-1 pt-3 text-[20px] font-extrabold text-ab-text">Articles</p>
      <KnowledgeRows hits={r.hits.slice(0, 3)} />
      {r.hits.length > 3 ? <Link href={`/explore?q=${encodeURIComponent(q)}&tab=articles`} className="block px-4 py-3 text-[15px] text-ab-ink hover:bg-ab-text/[0.03]">All articles</Link> : null}
    </div>
  );
}
