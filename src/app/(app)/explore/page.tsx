import type { Metadata } from "next";
import { Suspense } from "react";
import { ExploreView } from "@/features/discovery/ExploreView";
import { CenterSpinner } from "@/components/ui/Spinner";

export const metadata: Metadata = {
  title: "Explore People, Posts and Communities",
  description: "Search Alienbook for people, posts, #topics and communities, and see what's happening now.",
  alternates: { canonical: "/explore" },
};

export default function ExplorePage() {
  return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><ExploreView /></Suspense>;
}
