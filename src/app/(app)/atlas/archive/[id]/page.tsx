import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntryView } from "@/features/atlas/EntryView";
import { archiveIds, entryFor } from "@/features/atlas/entries";

export function generateStaticParams() { return archiveIds().map((id) => ({ id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const e = entryFor("archive", id);
  if (!e) return { title: "The Archive" };
  return { title: `${e.title} · The Archive`, description: e.lead.slice(0, 160), alternates: { canonical: e.href } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!entryFor("archive", id)) notFound();
  return <EntryView kind="archive" id={id} />;
}
