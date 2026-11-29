import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { AppealView } from "@/features/legal/AppealView";
export const metadata: Metadata = { title: "Appeal a decision", robots: { index: false } };
export default function AppealPage() { return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><AppealView /></Suspense>; }
