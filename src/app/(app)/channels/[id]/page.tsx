import type { Metadata } from "next";
import { CoursePage } from "@/features/academy/CoursePage";
import { anonServerClient } from "@/lib/supabase/server";
import { excerpt } from "@/lib/seo";
import { CourseFirst } from "@/features/seo/first";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Course", robots: { index: false } };
  const sb = anonServerClient();
  const { data } = sb ? await sb.from("channels").select("title, teaser").eq("id", id).maybeSingle() : { data: null };
  if (!data) return { title: "Course", robots: { index: false } };
  const description = excerpt(data.teaser || `${data.title} on Alienbook Academy.`, 160);
  return { title: data.title, description, alternates: { canonical: `/channels/${id}` }, openGraph: { type: "article", title: data.title, description, url: `/channels/${id}` } };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  return <CoursePage id={id.toLowerCase()} first={<CourseFirst id={id.toLowerCase()} />} />;
}
