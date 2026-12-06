import type { Metadata } from "next";
import { ReadingPage } from "@/features/lineage-quiz/ReadingPage";

export const metadata: Metadata = { title: "Lineage Reading: which star lineage are you?", description: "Thirteen questions about your birth sky, your dreams and your gifts, woven across 29 star lineages. Find your blend.", alternates: { canonical: "/reading" } };
export default function Page() { return <ReadingPage />; }
