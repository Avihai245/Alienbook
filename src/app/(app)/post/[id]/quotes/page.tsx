import type { Metadata } from "next";
import { QuotesView } from "@/features/social/QuotesView";
export const metadata: Metadata = { title: "Quotes", robots: { index: false } };
export default async function QuotesPage({ params }: { params: Promise<{ id: string }> }) { return <QuotesView id={(await params).id} />; }
