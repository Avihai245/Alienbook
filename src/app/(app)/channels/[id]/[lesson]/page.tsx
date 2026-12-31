import type { Metadata } from "next";
import { LessonReader } from "@/features/academy/LessonReader";
import { LessonFirst } from "@/features/seo/first";
import { serverLesson } from "@/features/seo/lessons";
import { excerpt } from "@/lib/seo";

type Props = { params: Promise<{ id: string; lesson: string }> };

/** Published lessons of free courses carry their own title and summary; anything else keeps a plain title, unindexed. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, lesson } = await params;
  const channel = id.toLowerCase(), l = decodeURIComponent(lesson);
  const url = `/channels/${channel}/${l}`;
  const s = await serverLesson(channel, l).catch(() => null);
  if (!s) return { title: "Lesson", alternates: { canonical: url }, robots: { index: false, follow: true } };
  const description = excerpt(s.summary, 160);
  return { title: s.title, description, alternates: { canonical: url }, openGraph: { type: "article", title: s.title, description, url }, twitter: { card: "summary_large_image", title: s.title, description } };
}

export default async function Page({ params }: Props) {
  const { id, lesson } = await params;
  const channel = id.toLowerCase(), l = decodeURIComponent(lesson);
  return <LessonReader id={channel} lessonId={l} first={<LessonFirst course={channel} lesson={l} />} />;
}
