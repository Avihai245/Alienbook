import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { FollowView } from "@/features/discovery/FollowView";
export const metadata: Metadata = { title: "Who to follow", robots: { index: false } };
export default function FollowPage() { return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><FollowView /></Suspense>; }
