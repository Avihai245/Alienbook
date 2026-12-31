import "server-only";
import { anonServerClient } from "@/lib/supabase/server";
import { courseContent, cleanText, paragraphs } from "@/features/academy/content";
import { doneBriefs } from "@/features/briefs/server";

// Courses and lessons as the server reads them. Free courses only: a paid lesson's text is never put in a public page.
export type ServerCourse = { id: string; title: string; teaser: string | null; price: number; lessons: { id: string; title: string }[] };

export async function serverCourses(): Promise<ServerCourse[]> {
  const sb = anonServerClient();
  if (!sb) return [];
  const [{ data }, briefs] = await Promise.all([sb.from("channels").select("id,title,teaser,price").order("created_at", { ascending: false }), doneBriefs("lesson", 2000)]);
  const written = briefs.map((b) => { const [, channel, n] = b.ref.split(":"); return { channel, n: Number(n), title: b.title }; }).sort((a, b) => a.n - b.n);
  return ((data ?? []) as Omit<ServerCourse, "lessons">[]).map((c) => ({
    ...c, lessons: courseContent(c)?.lessons.map((l) => ({ id: l.id, title: l.title })) ?? written.filter((w) => w.channel === c.id).map((w) => ({ id: `db-${w.n}`, title: w.title })),
  })).filter((c) => c.lessons.length > 0);
}

export type ServerLesson = { course: { id: string; title: string }; title: string; body: string; summary: string; next: { id: string; title: string } | null };
export async function serverLesson(courseId: string, lessonId: string): Promise<ServerLesson | null> {
  const course = (await serverCourses()).find((c) => c.id === courseId);
  const i = course ? course.lessons.findIndex((l) => l.id === lessonId) : -1;
  if (!course || course.price > 0 || i < 0) return null;
  let body = courseContent(course)?.lessons.find((l) => l.id === lessonId)?.body ?? null, summary = "";
  if (!body) {
    const n = /^db-(\d+)$/.exec(lessonId)?.[1], sb = anonServerClient();
    if (!n || !sb) return null;
    const { data } = await sb.from("briefs").select("body,summary").eq("ref", `lesson:${courseId}:${n}`).eq("status", "done").maybeSingle();
    body = (data?.body as string | null) ?? null; summary = (data?.summary as string | null) ?? "";
  }
  if (!body) return null;
  return { course: { id: course.id, title: course.title }, title: course.lessons[i].title, body, summary: summary || cleanText(paragraphs(body).find((p) => !p.startsWith("## ")) ?? ""), next: course.lessons[i + 1] ?? null };
}
