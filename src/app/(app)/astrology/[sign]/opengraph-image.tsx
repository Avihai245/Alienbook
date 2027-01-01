import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { astrologyCard } from "@/features/astrology/og";
import { SIGNS, realOf, signOf } from "@/features/astrology/signs";

export const alt = "A sign of the zodiac on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export default async function Image({ params }: { params: { sign: string } | Promise<{ sign: string }> }) {
  const s = signOf((await params).sign) ?? SIGNS[0];
  return astrologyCard({ con: realOf(s.key)!.con, over: s.dates, title: s.name, sub: s.sun, color: s.color });
}
