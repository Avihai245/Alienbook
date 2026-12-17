import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { articleJsonLd, briefMeta } from "@/features/briefs/server";
import { JsonLd } from "@/features/briefs/JsonLd";
import { EntryView } from "@/features/atlas/EntryView";
import { timelineIds, entryFor } from "@/features/atlas/entries";

export function generateStaticParams() { return timelineIds().map((id) => ({ id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const e = entryFor("timeline", id);
  if (!e) return { title: "The Record" };
  return { title: `${e.title} · The Record`, description: e.lead.slice(0, 160), alternates: { canonical: e.href } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = entryFor("timeline", id);
  if (!e) notFound();
  const b = await briefMeta(e.ref);
  return <>{b ? <JsonLd json={articleJsonLd(b, e.href)} /> : null}<EntryView kind="timeline" id={id} /></>;
}
