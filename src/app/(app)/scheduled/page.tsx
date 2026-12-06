import type { Metadata } from "next";
import { ScheduledView } from "@/features/posts/ScheduledView";

export const metadata: Metadata = { title: "Scheduled", robots: { index: false } };
export default function Page() { return <ScheduledView />; }
