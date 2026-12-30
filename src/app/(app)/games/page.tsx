import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { GamesScreen } from "@/features/extras/games/GamesScreen";
export const metadata: Metadata = { title: "Games", description: "Train your mind and your third eye with quick games for memory, focus and perception. Three games a day, new every day.", alternates: { canonical: "/games" } };
export default function Games() { return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><GamesScreen /></Suspense>; }
