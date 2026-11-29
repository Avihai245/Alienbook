import type { Metadata } from "next";
import { TicketsList } from "@/features/support/TicketsList";
export const metadata: Metadata = { title: "Your support requests", robots: { index: false } };
export default function SupportTicketsPage() { return <TicketsList />; }
