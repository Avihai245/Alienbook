import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StarPage } from "@/features/star/StarPage";
import { findStar, lightLine, readStar, starTitle } from "@/features/star/star";

export const revalidate = 86400;
type P = { params: Promise<{ slug: string }> };

// A shared star. It carries a day from someone's life, so search engines are asked to stay out of it.
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = readStar((await params).slug);
  if (!r) return { robots: { index: false } };
  const f = findStar(r.kind, r.at), title = `${starTitle(f, false)}. Which star is yours?`, description = lightLine(f, false);
  return { title, description, robots: { index: false, follow: true }, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params }: P) {
  const { slug } = await params;
  if (!readStar(slug)) notFound();
  return <StarPage slug={slug} />;
}
