import type { Metadata } from "next";
import { HistoryView } from "@/features/discovery/HistoryView";
export const metadata: Metadata = { title: "History", robots: { index: false } };
export default function HistoryPage() { return <HistoryView />; }
