import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SECTION_SLUGS, WireIndex, type SectionSlug } from "@/features/wire/WireIndex";
import { SECTION } from "@/features/wire/sections";

export const revalidate = 600;
export function generateStaticParams() { return SECTION_SLUGS.map((section) => ({ section })); }

export async function generateMetadata({ params }: { params: Promise<{ section: string }> }): Promise<Metadata> {
  const { section } = await params;
  if (!SECTION_SLUGS.includes(section as SectionSlug)) return { title: "The Wire" };
  return { title: `${SECTION[section]} · The Wire`, description: `Every ${SECTION[section].toLowerCase()} story on the Alienbook Wire, newest first, each with its sources.`, alternates: { canonical: `/wire/s/${section}` } };
}

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!SECTION_SLUGS.includes(section as SectionSlug)) notFound();
  return <WireIndex section={section as SectionSlug} />;
}
