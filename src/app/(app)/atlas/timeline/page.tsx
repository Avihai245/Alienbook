import type { Metadata } from "next";
import { TimelineView } from "@/features/atlas/TimelineView";

export const metadata: Metadata = { title: "The Record: UFO/UAP disclosure timeline", description: "From Kenneth Arnold in 1947 to the Pentagon's PURSUE files in 2026, every turning point, sourced and labelled.", alternates: { canonical: "/atlas/timeline" } };
export default function Page() { return <TimelineView />; }
