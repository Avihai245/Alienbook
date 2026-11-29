import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { SupportHome } from "@/features/support/SupportHome";
export const metadata: Metadata = { title: "Support", description: "Help topics for Alienbook and a way to contact the support team.", alternates: { canonical: "/support" } };
export default function SupportPage() {
  return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><SupportHome /></Suspense>;
}
