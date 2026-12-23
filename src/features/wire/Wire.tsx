"use client";
// The Wire: what the world is saying right now about disclosure, space and frontier science. Every headline opens
// our own brief of the story inside Alienbook; "Discuss" opens the composer with that page.
import Link from "next/link";
import { useEffect, useState } from "react";
import { MessageSquarePlus, Radio } from "lucide-react";
import { fetchBriefSummaries } from "@/features/briefs/brief";
import { siteUrl } from "@/lib/site";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { useAuth } from "@/features/auth/AuthProvider";
import { compose } from "@/components/shell/compose-store";
import { SECTION } from "./sections";
import { formatRelative } from "@/lib/format";

type Item = { id: string; url: string; title: string; source: string; topic: "disclosure" | "space" | "frontier"; published_at: string; fetched_at: string };
const TOPICS: { key: Item["topic"] | "all"; label: string }[] = [{ key: "all", label: "All" }, { key: "disclosure", label: "Disclosure" }, { key: "space", label: "Space" }, { key: "frontier", label: "Frontier" }];
const TAG: Record<Item["topic"], string> = { disclosure: "#Disclosure", space: "#Space", frontier: "#Frontier" };

async function load(): Promise<Item[]> {
  const { data } = await supabase().from("wire_items").select("id,url,title,source,topic,published_at,fetched_at").order("published_at", { ascending: false }).limit(40);
  return (data ?? []) as Item[];
}
let nudged = false;
/** Ask the server to refresh if what we have is stale; the function throttles itself. */
async function nudge(items: Item[]) {
  if (nudged) return false;
  const newest = Math.max(0, ...items.map((i) => new Date(i.fetched_at).getTime()));
  if (Date.now() - newest < 30 * 60_000) return false;
  nudged = true;
  const token = (await supabase().auth.getSession()).data.session?.access_token ?? env.supabaseAnonKey;
  const r = await fetch(`${env.supabaseUrl}/functions/v1/wire`, { method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey } }).catch(() => null);
  return !!r?.ok;
}

export function Wire({ compact }: { compact?: boolean }) {
  const { user } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Item[] | null>(null);
  const [topic, setTopic] = useState<(typeof TOPICS)[number]["key"]>("all");
  const [sums, setSums] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!items?.length || compact) return;
    let on = true;
    fetchBriefSummaries(items.map((i) => `wire:${i.id}`)).then((x) => on && setSums(x)).catch(() => {});
    return () => { on = false; };
  }, [items, compact]);
  useEffect(() => {
    let on = true;
    load().then(async (x) => { if (!on) return; setItems(x); if (await nudge(x)) { const y = await load(); if (on) setItems(y); } }).catch(() => on && setItems([]));
    return () => { on = false; };
  }, []);
  const list = (items ?? []).filter((i) => topic === "all" || i.topic === topic).slice(0, compact ? 5 : 12);
  const discuss = (i: Item) => (user ? compose.open({ text: `${i.title}\n${siteUrl()}/wire/${i.id}\n\n${TAG[i.topic]} ` }) : router.push("/auth?next=/explore"));
  if (items && !items.length) return null;
  return (
    <section aria-label="The Wire" className={compact ? "rounded-2xl border border-ab-line p-4" : "border-b border-ab-line px-5 py-10 sm:px-8"}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={`flex items-center gap-2 font-extrabold text-ab-text ${compact ? "text-[17px]" : "text-[24px]"}`}><span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ab-accent opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-ab-accent" /></span>The Wire</h2>
        {!compact ? <p className="hidden text-[13px] text-ab-muted sm:block">What the world is saying right now</p> : <Radio className="h-4 w-4 text-ab-muted" />}
      </div>
      {!compact ? <div className="mt-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">{TOPICS.map((t) => <button key={t.key} onClick={() => setTopic(t.key)} aria-pressed={topic === t.key} className={`h-8 shrink-0 rounded-full px-3.5 text-[13px] font-bold ${topic === t.key ? "bg-ab-text text-ab-bg" : "border border-ab-line2 text-ab-muted"}`}>{t.label}</button>)}</div> : null}
      <ol className={`mt-3 ${compact ? "space-y-3" : "grid gap-3 md:grid-cols-2"}`}>
        {items === null ? [0, 1, 2].map((k) => <li key={k} className="ab-skeleton h-16 rounded-xl" />) : list.map((i, n) => (
          <li key={i.id} className={compact ? "" : "rounded-2xl border border-ab-line p-4"}>
            <p className="text-[12px] text-ab-muted">{compact ? `${n + 1} · ` : ""}{SECTION[i.topic] ?? "Newsroom"} · {formatRelative(i.published_at)}</p>
            <Link href={`/wire/${i.id}`} className={`mt-0.5 block font-bold text-ab-text hover:underline ${compact ? "line-clamp-2 text-[14px] leading-5" : "text-[16px] leading-6"}`}>{i.title}</Link>
            {!compact && sums[`wire:${i.id}`] ? <p className="mt-1 line-clamp-3 text-[14px] leading-5 text-ab-muted">{sums[`wire:${i.id}`]}</p> : null}
            <div className="mt-1.5 flex items-center gap-3">
              <button onClick={() => discuss(i)} className="inline-flex items-center gap-1 text-[13px] font-bold text-ab-ink hover:underline"><MessageSquarePlus className="h-3.5 w-3.5" />Discuss</button>
              {!compact ? <Link href={`/wire/${i.id}`} className="text-[13px] font-semibold text-ab-muted hover:text-ab-text">Read the brief</Link> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
