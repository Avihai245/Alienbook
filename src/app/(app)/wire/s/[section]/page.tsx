import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SECTION_SLUGS, WireIndex, type SectionSlug } from "@/features/wire/WireIndex";

export const revalidate = 600;
// Titles in the words people search for; the page itself keeps the section's short name.
const SEARCH: Record<SectionSlug, { title: string; description: string }> = {
  disclosure: { title: "UFO & UAP News: Sightings, Files and Hearings", description: "The latest UFO and UAP news: new sightings, Pentagon files, hearings in Congress and cases from around the world. Newest first, each story with its sources." },
  space: { title: "Space News: New Planets, NASA and the Search for Life", description: "The latest space news: NASA missions, new planets, strange objects and the search for life beyond Earth. In plain words, each story with its sources." },
  frontier: { title: "Archaeology News: New Discoveries from the Ancient World", description: "The latest archaeology news: tombs, lost cities, old texts and new finds from Egypt to the Maya. In plain words, each story with its sources." },
  tech: { title: "Future Technology News: Robots, Energy and Engines", description: "The latest on robots, chips, energy and engines that used to be science fiction, and how far along they really are. Each story with its sources." },
};
export function generateStaticParams() { return SECTION_SLUGS.map((section) => ({ section })); }

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  if (!SECTION_SLUGS.includes(section as SectionSlug)) return { title: "The Wire" };
  return { ...SEARCH[section as SectionSlug], alternates: { canonical: `/wire/s/${section}` } };
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!SECTION_SLUGS.includes(section as SectionSlug)) notFound();
  return <WireIndex section={section as SectionSlug} />;
}
