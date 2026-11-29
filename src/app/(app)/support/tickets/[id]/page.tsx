import type { Metadata } from "next";
import { TicketThread } from "@/features/support/TicketThread";
export const metadata: Metadata = { title: "Support request", robots: { index: false } };
export default async function SupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  return <TicketThread id={(await params).id} />;
}
