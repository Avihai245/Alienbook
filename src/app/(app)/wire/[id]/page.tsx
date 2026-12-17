import type { Metadata } from "next";
import { WireTopic } from "@/features/wire/WireTopic";
import { articleJsonLd, briefMeta, briefMetadata } from "@/features/briefs/server";
import { JsonLd } from "@/features/briefs/JsonLd";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return briefMetadata(await briefMeta(`wire:${id}`), `/wire/${id}`, "On the Wire", "The Wire");
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await briefMeta(`wire:${id}`);
  return <>{b ? <JsonLd json={articleJsonLd(b, `/wire/${id}`)} /> : null}<WireTopic id={id} /></>;
}
