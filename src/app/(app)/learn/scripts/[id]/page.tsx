import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonView } from "@/features/readings/LessonView";
import { LESSONS, lessonById } from "@/features/readings/scripts";
import { readingById } from "@/features/readings/readings";

type P = { params: Promise<{ id: string }> };
export const generateStaticParams = () => LESSONS.map((l) => ({ id: l.id }));

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const l = lessonById((await params).id);
  if (!l) return { title: "Lesson not found" };
  const p = readingById(l.reading)!.photo;
  return { title: l.title, description: l.lead, alternates: { canonical: `/learn/scripts/${l.id}` }, openGraph: { title: l.title, description: l.lead, images: [{ url: p.src, width: p.w, height: p.h, alt: p.alt }] } };
}
export default async function Page({ params }: P) {
  const { id } = await params;
  if (!lessonById(id)) notFound();
  return <LessonView id={id} />;
}
