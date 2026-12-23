import "server-only";
import type { Metadata } from "next";
import { anonServerClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { BRIEF_COLS, type Brief } from "./brief";

// Server-side reads of finished briefs for page metadata, structured data, the Wire index and the sitemap.
// Anonymous client: RLS returns only briefs with status 'done', the same a signed-out reader sees.

export type BriefMeta = { ref: string; kind: string; title: string; summary: string | null; updated_at: string; created_at: string; sources: { title: string; url: string }[] | null; source_name?: string | null };
const META = "ref,kind,title,summary,updated_at,created_at,sources,source_name";

export async function briefMeta(ref: string): Promise<BriefMeta | null> {
  const sb = anonServerClient();
  if (!sb) return null;
  const { data } = await sb.from("briefs").select(META).eq("ref", ref).eq("status", "done").maybeSingle();
  return (data as BriefMeta) ?? null;
}

/** The whole finished brief, read on the server so the article is in the page's HTML for readers and search engines. */
export async function briefFull(ref: string): Promise<Brief | null> {
  const sb = anonServerClient();
  if (!sb) return null;
  const { data } = await sb.from("briefs").select(BRIEF_COLS).eq("ref", ref).eq("status", "done").maybeSingle();
  return (data as Brief) ?? null;
}

/** A Wire headline (it may be gone while its article stays: then the article stands on its own). */
export type WireItem = { id: string; url: string; title: string; source: string; topic: string; published_at: string };
export async function wireItem(id: string): Promise<WireItem | null> {
  const sb = anonServerClient();
  if (!sb || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await sb.from("wire_items").select("id,url,title,source,topic,published_at").eq("id", id).maybeSingle();
  return (data as WireItem) ?? null;
}

export async function doneBriefs(kind: "wire" | "archive" | "timeline" | "lesson", limit = 1000): Promise<BriefMeta[]> {
  const sb = anonServerClient();
  if (!sb) return [];
  const { data } = await sb.from("briefs").select(META).eq("kind", kind).eq("status", "done").order("created_at", { ascending: false }).limit(limit);
  return (data as BriefMeta[]) ?? [];
}

/** Page metadata for a brief, with a fallback when it is not written yet. */
export function briefMetadata(b: BriefMeta | null, path: string, fallbackTitle: string, section: string): Metadata {
  if (!b) return { title: fallbackTitle, alternates: { canonical: path } };
  const description = (b.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  return {
    title: `${b.title} · ${section}`,
    description,
    alternates: { canonical: path },
    openGraph: { type: "article", title: b.title, description, url: path, publishedTime: b.created_at, modifiedTime: b.updated_at, siteName: "Alienbook" },
    twitter: { card: "summary_large_image", title: b.title, description },
  };
}

/** schema.org Article for search engines. Serialized with "<" escaped so text can never close the script tag. */
export function articleJsonLd(b: BriefMeta, path: string): string {
  const url = `${env.siteUrl}${path}`;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": b.kind === "lesson" ? "LearningResource" : "Article",
    headline: b.title.slice(0, 110),
    description: b.summary ?? undefined,
    datePublished: b.created_at,
    dateModified: b.updated_at,
    mainEntityOfPage: url,
    url,
    author: { "@type": "Organization", name: "Alienbook newsroom", url: `${env.siteUrl}/about/editorial` },
    publisher: { "@type": "Organization", name: "Alienbook", url: env.siteUrl, logo: { "@type": "ImageObject", url: `${env.siteUrl}/icons/icon-512.png` } },
    citation: (b.sources ?? []).slice(0, 8).map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url })),
  }).replace(/</g, "\\u003c");
}
