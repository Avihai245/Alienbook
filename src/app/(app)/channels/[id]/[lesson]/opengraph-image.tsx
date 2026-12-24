import { anonServerClient } from "@/lib/supabase/server";
import { briefMeta } from "@/features/briefs/server";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A lesson on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

export default async function Image({ params }: { params: { id: string; lesson: string } | Promise<{ id: string; lesson: string }> }) {
  const p = await params;
  const id = p.id.toLowerCase();
  const n = /^db-(\d+)$/.exec(decodeURIComponent(p.lesson))?.[1];
  const sb = anonServerClient();
  const [b, course] = await Promise.all([
    n ? briefMeta(`lesson:${id}:${n}`).catch(() => null) : Promise.resolve(null),
    sb && /^[0-9a-f-]{36}$/.test(id) ? sb.from("channels").select("title").eq("id", id).maybeSingle().then((r) => (r.data as { title: string } | null)?.title ?? null) : Promise.resolve(null),
  ]);
  return ogCard({
    eyebrow: `Lesson${n ? ` ${n}` : ""}${course ? ` · ${course}` : " · Alienbook Academy"}`,
    title: b?.title ?? course ?? "A lesson on Alienbook",
    summary: b?.summary,
    footer: "Free. A short lesson and three questions",
  });
}
