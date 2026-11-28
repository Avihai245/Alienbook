import type { Metadata } from "next";
import { LessonReader } from "@/features/academy/LessonReader";

type Props = { params: Promise<{ id: string; lesson: string }> };

export const metadata: Metadata = { title: "Lesson", robots: { index: false, follow: true } };

export default async function Page({ params }: Props) {
  const { id, lesson } = await params;
  return <LessonReader id={id.toLowerCase()} lessonId={decodeURIComponent(lesson)} />;
}
