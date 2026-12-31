import type { MetadataRoute } from "next";
import { TOPICS } from "@/features/topics/topics";
import { anonServerClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { READINGS } from "@/features/readings/readings";
import { LESSONS } from "@/features/readings/scripts";
import { entries } from "@/features/atlas/entries";
import { doneBriefs } from "@/features/briefs/server";
import { ANSWERS, answerHref } from "@/features/answers/answers";
import { COUNTRY_PAGES } from "@/features/atlas/country";
import { TRACKER_REVIEWED } from "@/features/atlas/tracker";
import { profileWorthIndexing, worthIndexing } from "@/features/seo/quality";
import { serverCourses } from "@/features/seo/lessons";
import { DOSSIERS } from "@/features/atlas/dossiers";

export const revalidate = 3600;

// Public content only (anon client → RLS): real beings' public profiles and transmissions and
// public communities. Demo/automated profiles and their posts are excluded from indexing.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env.siteUrl;
  const out: MetadataRoute.Sitemap = ["", "/feed", "/arrival", "/every-world", "/star", "/games", "/sound", "/answers", "/open-record", "/explore", "/communities", "/channels", "/species", "/guides", "/atlas", "/atlas/readings", "/learn/scripts", "/learn/cipher", "/atlas/tracker", "/atlas/timeline", "/atlas/archive", "/atlas/2027", "/wire", "/wire/today", "/wire/s/disclosure", "/wire/s/space", "/wire/s/frontier", "/wire/s/tech", "/pages", "/learn", "/membership", "/about", "/connect", "/about/editorial"]
    .map((p) => ({ url: `${base}${p}`, changeFrequency: "daily", priority: p === "" ? 1 : 0.6 }));
  const sb = anonServerClient();
  if (!sb) return out;
  const [{ data: profiles }, { data: posts }, { data: comms }] = await Promise.all([
    sb.from("profiles").select("handle, bio, created_at, is_demo, is_protected, account_status").eq("is_demo", false).eq("is_protected", false).eq("account_status", "active").limit(5000),
    sb.from("transmissions").select("id, content, media_urls, created_at, edited_at, author_id, visibility, profiles:author_id(is_demo)").is("parent_id", null).eq("visibility", "public").is("deleted_at", null).order("created_at", { ascending: false }).limit(5000),
    sb.from("communities").select("slug, created_at").eq("visibility", "public").eq("status", "active").limit(1000),
  ]);
  // Only what is worth finding in a search (features/seo/quality.ts), the same rule as each page's own robots tag.
  for (const p of profiles ?? []) if (profileWorthIndexing({ bio: p.bio })) out.push({ url: `${base}/profile/${p.handle}`, lastModified: p.created_at, changeFrequency: "weekly", priority: 0.5 });
  for (const t of (posts ?? []) as unknown as { id: string; content: string | null; media_urls: string[] | null; created_at: string; edited_at: string | null; profiles: { is_demo: boolean } | null }[]) {
    if (t.profiles?.is_demo || !worthIndexing(t)) continue;
    out.push({ url: `${base}/post/${t.id}`, lastModified: t.edited_at ?? t.created_at, changeFrequency: "monthly", priority: 0.4 });
  }
  for (const c of comms ?? []) out.push({ url: `${base}/communities/${c.slug}`, lastModified: c.created_at, changeFrequency: "daily", priority: 0.5 });
  for (const l of LESSONS) out.push({ url: `${base}/learn/scripts/${l.id}`, changeFrequency: "monthly", priority: 0.6 });
  for (const r of READINGS) out.push({ url: `${base}/atlas/readings/${r.id}`, changeFrequency: "monthly", priority: 0.7 });
  for (const t of TOPICS) out.push({ url: `${base}/atlas/t/${t.slug}`, changeFrequency: "daily", priority: 0.7 });
  for (const a of ANSWERS) out.push({ url: `${base}${answerHref(a)}`, lastModified: a.checked, changeFrequency: "monthly", priority: 0.9 });
  for (const c of COUNTRY_PAGES) out.push({ url: `${base}/atlas/country/${c.slug}`, lastModified: TRACKER_REVIEWED, changeFrequency: "monthly", priority: 0.7 });
  for (const d of DOSSIERS) out.push({ url: `${base}/atlas/${d.key}`, changeFrequency: "monthly", priority: 0.6 });
  out.push({ url: `${base}/atlas/topics`, changeFrequency: "daily", priority: 0.7 });
  // The newsroom's own articles: the Wire, every Archive and Record entry, and written lessons.
  const [wire, courses] = await Promise.all([doneBriefs("wire", 5000), serverCourses()]);
  for (const b of wire) out.push({ url: `${base}/wire/${b.ref.slice(5)}`, lastModified: b.updated_at, changeFrequency: "monthly", priority: 0.7 });
  for (const e of [...entries("archive"), ...entries("timeline")]) out.push({ url: `${base}${e.href}`, changeFrequency: "monthly", priority: 0.7 });
  for (const c of courses) {
    out.push({ url: `${base}/channels/${c.id}`, changeFrequency: "monthly", priority: 0.6 });
    if (c.price === 0) for (const l of c.lessons) out.push({ url: `${base}/channels/${c.id}/${l.id}`, changeFrequency: "monthly", priority: 0.6 });
  }
  return out;
}
