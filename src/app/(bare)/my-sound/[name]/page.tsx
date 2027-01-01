import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NamePage } from "@/features/creative/NamePage";
import { readNameSlug } from "@/features/creative/name-sound";

export const revalidate = 86400;
type P = { params: Promise<{ name: string }> };

// A shared name belongs to a person, so search engines are asked to stay out of it.
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = readNameSlug((await params).name);
  if (!s) return { robots: { index: false } };
  const title = `The sound of ${s.name}`, description = "Every letter is a note. Press play to hear it, then find out what your own name sounds like.";
  return { title, description, robots: { index: false, follow: true }, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params }: P) {
  const s = readNameSlug((await params).name);
  if (!s) notFound();
  return <NamePage name={s.name} />;
}
