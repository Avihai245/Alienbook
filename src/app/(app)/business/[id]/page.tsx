import type { Metadata } from "next";
import { OverviewView } from "@/features/business/OverviewView";
export const metadata: Metadata = { title: "Business overview", robots: { index: false, follow: false } };
export default function Page() { return <OverviewView />; }
