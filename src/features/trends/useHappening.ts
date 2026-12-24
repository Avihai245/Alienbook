"use client";
// Loads the last two weeks of finished Wire stories once per visit (refreshed after 10 minutes) and derives
// "What's happening" from them: the newest stories and the topics the newsroom covered most this week.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { getFeed } from "@/lib/api";
import { computeTrends, topStories, type Story, type Trend } from "./trends";

export type Happening = { stories: Story[]; top: Story[]; trends: Trend[] };

const TTL = 10 * 60_000;
let cache: { at: number; p: Promise<Story[]> } | null = null;

async function fetchStories(): Promise<Story[]> {
  const sb = supabase();
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data } = await sb.from("briefs").select("ref,title,summary,created_at").eq("kind", "wire").eq("status", "done").gte("created_at", since).order("created_at", { ascending: false }).limit(400);
  const rows = (data ?? []) as { ref: string; title: string; summary: string | null; created_at: string }[];
  const topic = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 100) {
    const ids = rows.slice(i, i + 100).map((r) => r.ref.slice(5));
    const { data: items } = await sb.from("wire_items").select("id,topic").in("id", ids);
    for (const it of (items ?? []) as { id: string; topic: string }[]) topic.set(it.id, it.topic);
  }
  // A brief whose headline was removed from the Wire has no topic any more: leave it out.
  return rows.filter((r) => topic.has(r.ref.slice(5))).map((r) => ({ id: r.ref.slice(5), title: r.title, summary: r.summary, topic: topic.get(r.ref.slice(5))!, at: r.created_at }));
}

export function loadStories(): Promise<Story[]> {
  if (!cache || Date.now() - cache.at > TTL) {
    const p = fetchStories().catch(() => { cache = null; return [] as Story[]; });
    cache = { at: Date.now(), p };
  }
  return cache.p;
}

// The text of this week's posts, so a trend also counts the people talking about it.
let postsCache: { at: number; p: Promise<string[]> } | null = null;
function loadPosts(): Promise<string[]> {
  if (!postsCache || Date.now() - postsCache.at > TTL) {
    const since = Date.now() - 7 * 86_400_000;
    const p = getFeed("latest", null, { limit: 100 })
      .then((r) => r.items.filter((x) => !x.deleted && new Date(x.created_at).getTime() >= since).map((x) => x.content ?? ""))
      .catch(() => { postsCache = null; return [] as string[]; });
    postsCache = { at: Date.now(), p };
  }
  return postsCache.p;
}

export function useHappening(): Happening | null {
  const [h, setH] = useState<Happening | null>(null);
  useEffect(() => {
    let on = true;
    Promise.all([loadStories(), loadPosts()]).then(([stories, posts]) => { if (on) setH({ stories, top: topStories(stories, 3), trends: computeTrends(stories, Date.now(), { posts }) }); });
    return () => { on = false; };
  }, []);
  return h;
}
