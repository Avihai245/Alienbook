import { topicBySlug } from "@/features/topics/topics";
import { topicContent } from "@/features/topics/server";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A topic in the Alienbook Record";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

export default async function Image({ params }: { params: { slug: string } | Promise<{ slug: string }> }) {
  const t = topicBySlug((await params).slug);
  if (!t) return ogCard({ eyebrow: "The Record", title: "Topics on Alienbook" });
  const c = await topicContent(t);
  const parts = [c.record.length ? n(c.record.length, "Record entry", "Record entries") : "", c.wire.length ? n(c.wire.length, "Wire story", "Wire stories") : "", c.lessons.length ? n(c.lessons.length, "lesson", "lessons") : ""].filter(Boolean);
  return ogCard({ eyebrow: `The Record · ${t.group}`, title: t.title, summary: t.lead, footer: parts.join(" · ") || "Everything on one page, with sources" });
}
