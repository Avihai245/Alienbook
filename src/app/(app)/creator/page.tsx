import type { Metadata } from "next";
import { CreatorStudio } from "@/features/extras/creator/CreatorStudio";
export const metadata: Metadata = { title: "Creator Studio", robots: { index: false }, alternates: { canonical: "/creator" } };
export default function Creator() { return <CreatorStudio />; }
