import "server-only";
// What Alienbook has on a topic, read on the server: every finished brief whose title or summary matches, and the
// Record's cases and timeline entries from code.
import { anonServerClient } from "@/lib/supabase/server";
import { entries } from "@/features/atlas/entries";
import { TIMELINE } from "@/features/atlas/timeline";
import { ARCHIVE } from "@/features/atlas/archive";
import { briefHref } from "@/features/topics/href";
import { TOPICS, matchesTopic, type Topic } from "./topics";
import { isSoft } from "@/features/wire/soft";

export type TopicItem = { ref: string; href: string; kind: string; title: string; summary: string | null; date: string };

type Row = { ref: string; kind: string; title: string; summary: string | null; created_at: string };
async function allBriefs(): Promise<Row[]> {
  const sb = anonServerClient();
  if (!sb) return [];
  const { data } = await sb.from("briefs").select("ref,kind,title,summary,created_at").eq("status", "done").order("created_at", { ascending: false }).limit(3000);
  return ((data ?? []) as Row[]).filter((r) => r.kind !== "wire" || !isSoft(r.title));
}

function recordFor(t: Topic): TopicItem[] {
  const tl = entries("timeline"), ar = entries("archive");
  const fromTimeline = TIMELINE.filter((e) => matchesTopic(t, `${e.title} ${e.body}`)).map((e) => {
    const x = tl.find((y) => y.title === e.title);
    return { ref: x?.ref ?? e.title, href: x?.href ?? "/atlas/timeline", kind: "timeline", title: e.title, summary: e.body, date: e.date };
  });
  const fromArchive = ARCHIVE.filter((a) => matchesTopic(t, `${a.title} ${a.summary}`)).map((a) => {
    const x = ar.find((y) => y.ref === `archive:${a.id}`);
    return { ref: `archive:${a.id}`, href: x?.href ?? "/atlas/archive", kind: "archive", title: a.title, summary: a.summary, date: String(a.year).slice(0, 4) };
  });
  return [...fromArchive, ...fromTimeline].sort((a, b) => a.date.localeCompare(b.date));
}

export async function topicContent(t: Topic): Promise<{ wire: TopicItem[]; record: TopicItem[]; lessons: TopicItem[] }> {
  const rows = await allBriefs();
  const hit = rows.filter((r) => matchesTopic(t, `${r.title} ${r.summary ?? ""}`));
  const item = (r: Row): TopicItem => ({ ref: r.ref, href: briefHref(r.ref), kind: r.kind, title: r.title, summary: r.summary, date: r.created_at });
  return {
    wire: hit.filter((r) => r.kind === "wire").map(item),
    record: recordFor(t),
    lessons: hit.filter((r) => r.kind === "lesson").map(item),
  };
}

/** How many pieces each topic has, for the topics index. */
export async function topicCounts(): Promise<Record<string, number>> {
  const rows = await allBriefs();
  const out: Record<string, number> = {};
  for (const t of TOPICS) out[t.slug] = rows.filter((r) => r.kind !== "archive" && r.kind !== "timeline" && matchesTopic(t, `${r.title} ${r.summary ?? ""}`)).length + recordFor(t).length;
  return out;
}
