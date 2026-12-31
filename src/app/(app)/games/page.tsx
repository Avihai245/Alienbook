import type { Metadata } from "next";
import { Suspense } from "react";
import { GameList } from "@/features/seo/first";
import { GamesScreen } from "@/features/extras/games/GamesScreen";
export const metadata: Metadata = { title: "Free Brain Games for Memory and Focus", description: "Train your mind and your third eye with quick games for memory, focus and perception. Three games a day, new every day.", alternates: { canonical: "/games" } };
export default function Games() { return <Suspense fallback={<GameList />}><GamesScreen first={<GameList />} /></Suspense>; }
