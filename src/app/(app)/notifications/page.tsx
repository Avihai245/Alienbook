import type { Metadata } from "next";
import { NotificationsView } from "@/features/discovery/NotificationsView";
export const metadata: Metadata = { title: "Notifications", robots: { index: false } };
export default function NotificationsPage() { return <NotificationsView />; }
