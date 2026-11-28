import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { GamesScreen } from "@/features/extras/games/GamesScreen";
export const metadata: Metadata = { title: "Games", description: "Play quick brain and reflex games, complete missions and climb the leaderboard.", alternates: { canonical: "/games" } };
export default function Games() { return <Suspense fallback={<main className="min-h-screen border-ab-line md:border-x"><CenterSpinner /></main>}><GamesScreen /></Suspense>; }
