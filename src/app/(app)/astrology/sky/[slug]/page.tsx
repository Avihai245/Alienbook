import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AstrologyHome } from "@/features/astrology/AstrologyHome";
import { readSky } from "@/features/astrology/chart";

export const revalidate = 86400;
type P = { params: Promise<{ slug: string }> };
// Someone's shared sky: signs only, never a date. Search engines are asked to stay out of it.
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = readSky((await params).slug); if (!t) return { robots: { index: false } };
  const title = `Sun in ${t.sun.name}${t.moon ? `, Moon in ${t.moon.name}` : ""}. How do our skies fit?`, description = "Enter the day you were born to see your real sky, and how the two of you fit.";
  return { title, description, robots: { index: false, follow: true }, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params }: P) { const { slug } = await params; if (!readSky(slug)) notFound(); return <AstrologyHome slug={slug} />; }
