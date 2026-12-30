import type { Metadata } from "next";
import { WaitlistView } from "@/features/admin/WaitlistView";
export const metadata: Metadata = { title: "Waitlist" };
export default function AdminWaitlistPage() { return <WaitlistView />; }
