import Link from "next/link";
import { anonServerClient } from "@/lib/supabase/server";
import { topicsFor } from "@/features/topics/topics";
import { SECTION } from "./sections";
import { isSoft } from "./soft";

// The Wire's front page, rendered on the server: every finished brief, newest first, with its section and topics.
// One page per section too (/wire/s/disclosure, /wire/s/space, /wire/s/frontier).
export const SECTION_SLUGS = ["disclosure", "space", "frontier"] as const;
export type SectionSlug = (typeof SECTION_SLUGS)[number];

type Row = { ref: string; title: string; summary: string | null; created_at: string };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const mono = "font-mono text-[11px] font-medium uppercase tracking-[0.1em]";

async function load(section?: SectionSlug) {
  const sb = anonServerClient();
  if (!sb) return [] as (Row & { topic: string })[];
  const { data } = await sb.from("briefs").select("ref,title,summary,created_at").eq("kind", "wire").eq("status", "done").order("created_at", { ascending: false }).limit(240);
  const rows = (data ?? []) as Row[];
  const topic = new Map<string, string>();
  for (let i = 0; i < rows.length; i += 80) {
    const ids = rows.slice(i, i + 80).map((r) => r.ref.slice(5));
    const { data: items } = await sb.from("wire_items").select("id,topic").in("id", ids);
    for (const it of (items ?? []) as { id: string; topic: string }[]) topic.set(it.id, it.topic);
  }
  const out = rows.filter((r) => !isSoft(r.title)).map((r) => ({ ...r, topic: topic.get(r.ref.slice(5)) ?? "" }));
  return section ? out.filter((r) => r.topic === section) : out;
}

export async function WireIndex({ section }: { section?: SectionSlug }) {
  const items = await load(section);
  const tab = (href: string, label: string, on: boolean) => (
    <Link href={href} aria-current={on ? "page" : undefined} className={`inline-flex h-9 shrink-0 items-center rounded-full border px-4 text-[14px] font-semibold ${on ? "border-ab-text bg-ab-text text-ab-bg" : "border-ab-line2 text-ab-text hover:bg-ab-text/[0.04]"}`}>{label}</Link>
  );
  return (
    <main className="min-h-screen border-ab-line md:border-x">
      <header className="border-b border-ab-line px-5 pb-5 pt-7">
        <p className={`${mono} text-ab-accent`}>The Wire</p>
        <h1 className="mt-1 text-[30px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text" style={{ fontFamily: "Saira, Figtree, sans-serif", fontWeight: 500 }}>{section ? SECTION[section] : "Read worldwide, every 30 minutes"}</h1>
        <p className="mt-2 max-w-[600px] text-[15px] leading-[22px] text-ab-muted">News on UAP, the sky and the ancient record from sources in eight languages, written up by our newsroom with what is documented kept apart from what is claimed. <Link href="/about/editorial" className="font-semibold text-ab-text hover:underline">How we write</Link></p>
        <Link href="/wire/today" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-ab-accent px-5 text-[15px] font-bold text-ab-onaccent hover:bg-ab-accent-hover">Read today&apos;s edition</Link>
        <nav aria-label="Sections" className="ab-noscroll mt-5 flex gap-2 overflow-x-auto">
          {tab("/wire", "All", !section)}
          {SECTION_SLUGS.map((s) => tab(`/wire/s/${s}`, SECTION[s], section === s))}
        </nav>
      </header>
      {items.length === 0 ? <p className="px-5 py-10 text-[15px] text-ab-muted">The newsroom is writing today’s briefs. Check back shortly.</p> : (
        <ol>
          {items.map((b) => {
            const topics = topicsFor(`${b.title} ${b.summary ?? ""}`, 3);
            return (
              <li key={b.ref} className="border-b border-ab-line">
                <Link href={`/wire/${b.ref.slice(5)}`} className="block px-5 py-4 transition-colors hover:bg-ab-text/[0.02]">
                  <p className={`${mono} text-ab-muted`}>{SECTION[b.topic] ?? "The Wire"} · {day(b.created_at)}</p>
                  <h2 className="mt-1 text-[17px] font-bold leading-[22px] text-ab-text">{b.title}</h2>
                  {b.summary ? <p className="mt-1 line-clamp-2 text-[15px] leading-5 text-ab-muted">{b.summary}</p> : null}
                  {topics.length ? <p className="mt-2 flex flex-wrap gap-1.5">{topics.map((t) => <span key={t.slug} className="rounded-full border border-ab-line2 px-2 py-0.5 text-[12px] text-ab-text2">{t.title}</span>)}</p> : null}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
