import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { env } from "@/lib/env";
import { photoFor } from "@/features/guides/photos";
import { poolOfTopic } from "@/features/pages/pages";
import { breadcrumbs, ldJson } from "@/features/seo/jsonld";
import { SECTION } from "@/features/wire/sections";
import { WireTopic } from "@/features/wire/WireTopic";
import { articleJsonLd, briefFull, briefMeta, briefMetadata, wireGone, wireItem } from "@/features/briefs/server";
import { JsonLd } from "@/features/briefs/JsonLd";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return briefMetadata(await briefMeta(`wire:${id}`), `/wire/${id}`, "On the Wire");
}

// The article is read on the server and rendered into the HTML; the conversation and related stories load after.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [b, meta, item] = await Promise.all([briefFull(`wire:${id}`), briefMeta(`wire:${id}`), wireItem(id)]);
  if (!meta && !item && (await wireGone(id))) notFound();
  // The picture is the one the page shows, so the search result and the story match.
  const photo = meta ? photoFor(item?.title ?? meta.title, meta.summary ?? "", poolOfTopic(item?.topic ?? ""), `wire:${id}`).src : undefined;
  const section = item && SECTION[item.topic] ? [[SECTION[item.topic], `/wire/s/${item.topic}`] as [string, string]] : [];
  return <>{meta ? <><JsonLd json={articleJsonLd(meta, `/wire/${id}`, photo)} /><JsonLd json={ldJson(breadcrumbs(env.siteUrl, [["News", "/wire"], ...section, [meta.title, `/wire/${id}`]]))} /></> : null}<WireTopic id={id} initialItem={item} initialBrief={b} /></>;
}
