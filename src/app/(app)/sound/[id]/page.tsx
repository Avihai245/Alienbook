import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SoundHealing } from "@/features/creative/SoundHealing";
import { TRACKS, trackById } from "@/features/creative/sound-engine";

type P = { params: Promise<{ id: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => TRACKS.map((t) => ({ id: t.id }));

/** One sound with its own address, so it can be sent to someone. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const t = trackById((await params).id); if (!t) return {};
  const description = `${t.desc}. ${t.durLabel} of sound healing on Alienbook, free. Not a medical treatment.`;
  return { title: t.title, description, alternates: { canonical: `/sound/${t.id}` }, openGraph: { title: t.title, description, url: `/sound/${t.id}` }, twitter: { card: "summary_large_image", title: t.title, description } };
}
export default async function Page({ params }: P) {
  const t = trackById((await params).id); if (!t) notFound();
  return <SoundHealing start={t.id} />;
}
