import { anonServerClient } from "@/lib/supabase/server";
import { OG_SIZE, OG_TYPE, ogCard } from "@/features/share/og";

export const alt = "A free course on Alienbook";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
export const revalidate = 3600;

export default async function Image({ params }: { params: { id: string } | Promise<{ id: string }> }) {
  const id = (await params).id.toLowerCase();
  const sb = anonServerClient();
  if (!sb || !/^[0-9a-f-]{36}$/.test(id)) return ogCard({ eyebrow: "Alienbook Academy", title: "Courses on the record, the sky and the ancient world" });
  const [{ data: c }, { count }] = await Promise.all([
    sb.from("channels").select("title,teaser,tag,price").eq("id", id).maybeSingle(),
    sb.from("briefs").select("ref", { count: "exact", head: true }).eq("kind", "lesson").eq("status", "done").like("ref", `lesson:${id}:%`),
  ]);
  if (!c) return ogCard({ eyebrow: "Alienbook Academy", title: "Courses on the record, the sky and the ancient world" });
  const course = c as { title: string; teaser: string | null; tag: string | null; price: number };
  return ogCard({
    eyebrow: `Alienbook Academy · ${course.price === 0 ? "Free course" : "Course"}${course.tag ? ` · ${course.tag}` : ""}`,
    title: course.title,
    summary: course.teaser,
    footer: count ? `${count} lessons, three questions each` : "Short lessons, three questions each",
  });
}
