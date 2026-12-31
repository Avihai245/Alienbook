import { answerBySlug } from "@/features/answers/answers";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A question answered on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 86400;

export default async function Image({ params }: { params: { slug: string } | Promise<{ slug: string }> }) {
  const a = answerBySlug((await params).slug);
  return ogCard({ eyebrow: "Common questions", title: a?.q ?? "Questions about aliens and UFOs", summary: a?.short, footer: "Every answer lists its sources" });
}
