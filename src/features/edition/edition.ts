import "server-only";
// The Daily Brief: one finite edition a day, made from the newsroom's own work (council seat 3). It is computed from
// finished briefs, so it needs no table: the lead (the story of the day with the most sources, whatever its subject), one story
// from each other section, one entry from the Record, one lesson, what happened on this day in the record, tonight's
// moon, and the question of the day.
import { anonServerClient } from "@/lib/supabase/server";
import { entries } from "@/features/atlas/entries";
import { TIMELINE } from "@/features/atlas/timeline";
import { moonPhase, nextMoon } from "@/features/sky/sky";
import { SECTION } from "@/features/wire/sections";
import { isSoft } from "@/features/wire/soft";
import { editionNumber } from "./number";
import { onThisDay as nearestInRecord } from "@/features/daily/daily";


export type EditionStory = { ref: string; href: string; title: string; summary: string | null; section: string; sources: number; question: string | null };
export type Edition = {
  number: number; date: Date;
  lead: EditionStory | null; also: EditionStory[];
  record: { href: string; title: string; meta: string; lead: string } | null;
  lesson: { href: string; title: string; summary: string | null } | null;
  onThisDay: { year: number; title: string; body: string; href: string; yearsAgo: number }[];
  moon: { name: string; illumination: number; nextFull: Date };
  question: string | null;
};

type Row = { ref: string; title: string; summary: string | null; question: string | null; sources: { url: string }[] | null; created_at: string };
const realSources = (r: Row) => (r.sources ?? []).filter((s) => !/news\.google\.com/.test(s.url)).length;
// The edition carries news and findings, not opinion, entertainment or listings.
// (the summary too: a lead story's summary that is about a film or a listing is not the day's news either).
const SOFT_SUMMARY = /\b(film|movie|thriller|episode|documentary|trailer|premiere|box office|streaming|celebrity|horoscope|astrology|tickets?)\b/i;
const newsworthy = (r: Row) => !isSoft(r.title) && !SOFT_SUMMARY.test(r.summary ?? "");

// Made at most once a minute on each server, and waited for, so the edition is always today's.
let memo: { at: number; edition: Promise<Edition> } | null = null;
export function todaysEdition(): Promise<Edition> {
  if (!memo || Date.now() - memo.at > 60_000) {
    const mine = { at: Date.now(), edition: makeEdition(new Date()) };
    memo = mine;
    mine.edition.then((e) => { if (!e.lead && memo === mine) memo = null; }, () => { if (memo === mine) memo = null; });
  }
  return memo.edition;
}

async function makeEdition(now: Date): Promise<Edition> {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const number = editionNumber(now);
  const sb = anonServerClient({ fresh: true });
  let lead: EditionStory | null = null;
  const also: EditionStory[] = [];
  let lesson: Edition["lesson"] = null;
  if (sb) {
    const since = new Date(now.getTime() - 36 * 3_600_000).toISOString();
    const { data: rows } = await sb.from("briefs").select("ref,title,summary,question,sources,created_at").eq("kind", "wire").eq("status", "done").gte("created_at", since).order("created_at", { ascending: false }).limit(160);
    const list = (rows ?? []) as Row[];
    const ids = list.map((r) => r.ref.slice(5));
    const { data: items } = ids.length ? await sb.from("wire_items").select("id,topic").in("id", ids) : { data: [] };
    const topic = new Map(((items ?? []) as { id: string; topic: string }[]).map((i) => [i.id, i.topic]));
    const story = (r: Row): EditionStory => ({ ref: r.ref, href: `/wire/${r.ref.slice(5)}`, title: r.title, summary: r.summary, section: SECTION[topic.get(r.ref.slice(5)) ?? ""] ?? "News", sources: realSources(r), question: r.question });
    const solid = list.filter((r) => realSources(r) >= 2 && newsworthy(r));
    const first = [...solid].sort((a, b) => realSources(b) - realSources(a))[0] ?? list[0];
    if (first) {
      lead = story(first);
      const seen = new Set([topic.get(first.ref.slice(5))]);
      for (const r of solid) {
        const t = topic.get(r.ref.slice(5));
        if (r.ref === first.ref || !t || seen.has(t)) continue;
        seen.add(t); also.push(story(r));
      }
      for (const r of solid) { if (also.length >= 4) break; if (r.ref !== first.ref && !also.some((a) => a.ref === r.ref)) also.push(story(r)); }
    }
    const { data: lessons } = await sb.from("briefs").select("ref,title,summary").eq("kind", "lesson").eq("status", "done").order("ref").limit(200);
    const ls = (lessons ?? []) as { ref: string; title: string; summary: string | null }[];
    if (ls.length) {
      const l = ls[number % ls.length];
      const [, ch, n] = l.ref.split(":");
      lesson = { href: `/channels/${ch}/db-${n}`, title: l.title, summary: l.summary };
    }
  }
  const rec = [...entries("archive"), ...entries("timeline")];
  const r = rec.length ? rec[(number * 7) % rec.length] : null;
  const md = `${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
  const tl = entries("timeline");
  const hrefOf = (title: string) => tl.find((x) => x.title === title)?.href ?? "/atlas/timeline";
  let onThisDay = TIMELINE.filter((e) => e.date.slice(5, 10) === md).map((e) => ({ year: e.year, title: e.title, body: e.body, href: hrefOf(e.title), yearsAgo: now.getUTCFullYear() - e.year }));
  if (!onThisDay.length) {
    // Nothing on this exact day: the nearest anniversary within a week.
    const n = nearestInRecord(now);
    if (n.days <= 7) onThisDay = [{ year: n.event.year, title: n.event.title, body: n.event.body, href: hrefOf(n.event.title), yearsAgo: n.years }];
  }
  const m = moonPhase(now);
  return {
    number, date: new Date(day), lead, also, lesson,
    record: r ? { href: r.href, title: r.title, meta: r.meta, lead: r.lead } : null,
    onThisDay, moon: { name: m.name, illumination: m.illumination, nextFull: nextMoon("full", now) },
    question: lead?.question ?? null,
  };
}
