import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LEGAL_DOCS, legalDoc } from "@/features/legal/docs";
import { LegalPage } from "@/features/legal/LegalPage";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export function generateStaticParams() { return LEGAL_DOCS.map((d) => ({ slug: d.slug })); }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = legalDoc((await params).slug);
  if (!doc) return { title: "Policy" };
  // Drafts stay out of search indexes until legal review is complete.
  return { title: doc.title, description: doc.description, alternates: { canonical: `/legal/${doc.slug}` }, robots: { index: false, follow: true } };
}

export default async function LegalRoute({ params }: Props) {
  const doc = legalDoc((await params).slug);
  if (!doc) notFound();
  return <LegalPage doc={doc} />;
}
