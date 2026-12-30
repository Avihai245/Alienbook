import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LazyLensCamera } from "@/features/lens/LazyLensCamera";
import { LENSES, lensById } from "@/features/lens/lenses";

type P = { params: Promise<{ id: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => LENSES.filter((l) => l.id !== "none").map((l) => ({ id: l.id }));

// The link people send to each other: it shows the lens on a face, and opens the camera with it on.
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const l = lensById((await params).id);
  if (!l) return {};
  const title = l.id === "which" ? "Which being are you?" : `${l.name} lens`, description = `${l.line} Try it on your own face.`, images = [{ url: `/lenses/${l.id}-card.jpg`, width: 1200, height: 630, alt: `The ${l.name} lens on a face` }];
  return { title, description, alternates: { canonical: `/lens/${l.id}` }, openGraph: { title, description, images }, twitter: { card: "summary_large_image", title, description, images } };
}
export default async function Page({ params }: P) {
  const l = lensById((await params).id);
  if (!l) notFound();
  return <LazyLensCamera initial={l.id} />;
}
