import type { Metadata } from "next";
import { LazyBeamStudio } from "@/features/creative/LazyBeamStudio";

export const metadata: Metadata = { title: "New beam", robots: { index: false, follow: false } };
export default function Page() { return <LazyBeamStudio />; }
