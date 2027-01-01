import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { astrologyCard } from "@/features/astrology/og";
import { readSky } from "@/features/astrology/chart";

export const alt = "A sky shared on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;
export default async function Image({ params }: { params: { slug: string } | Promise<{ slug: string }> }) {
  const t = readSky((await params).slug);
  if (!t) return astrologyCard({ con: "Leo", over: "Astrology", title: "Your sign has moved", sub: "See where the Sun really was the day you were born." });
  const more = [t.moon && `Moon in ${t.moon.name}`, t.rising && `${t.rising.name} rising`].filter(Boolean).join(", ");
  return astrologyCard({ con: t.real.con, over: more || "My sky", title: t.real.key === t.sun.key ? `${t.sun.name}, and the sky agrees` : `${t.sun.name}? The real sky says ${t.real.name}`, sub: "That is where the Sun really was the day I was born.", ask: "How do our skies fit?" });
}
