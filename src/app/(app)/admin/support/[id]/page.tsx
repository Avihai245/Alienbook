import type { Metadata } from "next";
import { SupportTicket } from "@/features/admin/support/SupportTicket";
export const metadata: Metadata = { title: "Support request" };
export default async function AdminSupportTicketPage({ params }: { params: Promise<{ id: string }> }) {
  return <SupportTicket id={(await params).id} />;
}
