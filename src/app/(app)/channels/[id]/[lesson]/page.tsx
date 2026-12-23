import type { Metadata } from "next";
import { LessonReader } from "@/features/academy/LessonReader";
import { briefMeta, briefMetadata } from "@/features/briefs/server";

type Props = { params: Promise<{ id: string; lesson: string }> };

/** Written lessons (db-<n>) carry their own title and summary; any other lesson keeps a plain title. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, lesson } = await params;
  const channel = id.toLowerCase();
  const l = decodeURIComponent(lesson);
  const path = `/channels/${channel}/${l}`;
  const n = /^db-(\d+)$/.exec(l)?.[1];
  const b = n ? await briefMeta(`lesson:${channel}:${n}`).catch(() => null) : null;
  return { ...briefMetadata(b, path, "Lesson", "Alienbook Academy"), robots: { index: !!b, follow: true } };
}

export default async function Page({ params }: Props) {
  const { id, lesson } = await params;
  return <LessonReader id={id.toLowerCase()} lessonId={decodeURIComponent(lesson)} />;
}
