import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostInsightsView } from "@/features/extras/creator/Insights";
export const metadata: Metadata = { title: "Transmission insights", robots: { index: false } };
export default async function PostInsightsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  return <PostInsightsView id={id} />;
}
