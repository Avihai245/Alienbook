import type { Metadata } from "next";
import { InsightsView } from "@/features/extras/creator/Insights";
export const metadata: Metadata = { title: "Insights", robots: { index: false }, alternates: { canonical: "/insights" } };
export default function InsightsPage() { return <InsightsView />; }
