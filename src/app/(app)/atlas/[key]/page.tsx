import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DossierView } from "@/features/atlas/DossierView";
import { dossierFor, DOSSIERS } from "@/features/atlas/dossiers";
import { SPECIES, isSpeciesKey } from "@/features/species/species";

export function generateStaticParams() { return DOSSIERS.map((d) => ({ key: d.key })); }

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  if (!isSpeciesKey(key) || !dossierFor(key)) return { title: "Atlas" };
  const d = dossierFor(key)!;
  return { title: `${SPECIES[key].name}: origins, lore and evidence`, description: `${d.home} ${d.firstSeen}`.slice(0, 160), alternates: { canonical: `/atlas/${key}` } };
}

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isSpeciesKey(key) || !dossierFor(key)) notFound();
  return <DossierView speciesKey={key} />;
}
