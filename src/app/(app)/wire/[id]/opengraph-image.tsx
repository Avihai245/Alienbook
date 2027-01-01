import { briefMeta, wireItem } from "@/features/briefs/server";
import { SECTION } from "@/features/wire/sections";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A story from the Alienbook newsroom";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

export default async function Image({ params }: { params: { id: string } | Promise<{ id: string }> }) {
  const { id } = await params;
  const [b, item] = await Promise.all([briefMeta(`wire:${id}`), wireItem(id)]);
  const sources = (b?.sources ?? []).filter((s) => !/news\.google\.com/.test(s.url)).length;
  return ogCard({
    eyebrow: `Alienbook News · ${SECTION[item?.topic ?? ""] ?? "Today"}`,
    title: b?.title ?? item?.title ?? "Alienbook News",
    summary: b?.summary,
    footer: sources >= 2 ? `Written up from ${sources} sources, each one linked` : "Written up by the Alienbook newsroom, with its sources",
  });
}
