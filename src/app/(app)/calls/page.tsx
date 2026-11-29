import type { Metadata } from "next";
import { CallsScreen } from "@/features/messaging/CallsScreen";

export const metadata: Metadata = { title: "Calls", robots: { index: false, follow: false } };

export default function CallsPage() { return <CallsScreen />; }
