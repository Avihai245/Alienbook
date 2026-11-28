import type { Metadata } from "next";
import { BeamStudio } from "@/features/creative/BeamStudio";

export const metadata: Metadata = { title: "New beam", robots: { index: false, follow: false } };
export default function Page() { return <BeamStudio />; }
