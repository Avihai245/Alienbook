import type { Metadata } from "next";
import { WireTopic } from "@/features/wire/WireTopic";
import { articleJsonLd, briefFull, briefMeta, briefMetadata, wireItem } from "@/features/briefs/server";
import { JsonLd } from "@/features/briefs/JsonLd";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return briefMetadata(await briefMeta(`wire:${id}`), `/wire/${id}`, "On the Wire", "The Wire");
}

// The article is read on the server and rendered into the HTML; the conversation and related stories load after.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [b, meta, item] = await Promise.all([briefFull(`wire:${id}`), briefMeta(`wire:${id}`), wireItem(id)]);
  return <>{meta ? <JsonLd json={articleJsonLd(meta, `/wire/${id}`)} /> : null}<WireTopic id={id} initialItem={item} initialBrief={b} /></>;
}
