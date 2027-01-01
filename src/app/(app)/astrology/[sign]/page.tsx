import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SignPage } from "@/features/astrology/SignPage";
import { SIGNS, signOf } from "@/features/astrology/signs";

type P = { params: Promise<{ sign: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => SIGNS.map((s) => ({ sign: s.key }));
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const s = signOf((await params).sign); if (!s) return {};
  const title = `${s.name}: dates, meaning, today and best matches`, description = `${s.name} (${s.dates}). ${s.sun} Today's reading, Moon and rising in ${s.name}, and when the Sun is really in its stars.`;
  return { title, description, alternates: { canonical: `/astrology/${s.key}` }, openGraph: { title, description, url: `/astrology/${s.key}` }, twitter: { card: "summary_large_image", title, description } };
}
export default async function Page({ params }: P) { const s = signOf((await params).sign); if (!s) notFound(); return <SignPage sign={s} />; }
