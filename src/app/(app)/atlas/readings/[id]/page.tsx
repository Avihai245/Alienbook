import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReadingView } from "@/features/readings/ReadingView";
import { READINGS, readingById } from "@/features/readings/readings";

export const dynamicParams = false;
export function generateStaticParams() { return READINGS.map((r) => ({ id: r.id })); }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = readingById((await params).id);
  if (!r) return { title: "The Reading Room" };
  const url = `/atlas/readings/${r.id}`;
  return { title: r.title, description: r.lede, alternates: { canonical: url }, openGraph: { title: r.title, description: r.lede, url, type: "article", images: [{ url: r.photo.src, width: r.photo.w, height: r.photo.h, alt: r.photo.alt }] }, twitter: { card: "summary_large_image", title: r.title, description: r.lede, images: [r.photo.src] } };
}

export default async function ReadingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!readingById(id)) notFound();
  return <ReadingView id={id} />;
}
