import { OG_SIZE, OG_TYPE } from "@/features/share/og";
import { starCard } from "@/features/star/og";
import { findStar, readStar } from "@/features/star/star";

export const alt = "A star found on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;
export default async function Image({ params }: { params: { slug: string } | Promise<{ slug: string }> }) {
  const r = readStar((await params).slug);
  return starCard(r ? findStar(r.kind, r.at) : null);
}
