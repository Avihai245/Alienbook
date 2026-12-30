import type { Metadata } from "next";
import { SpeciesLibrary } from "@/features/avatar/SpeciesLibrary";

export const metadata: Metadata = {
  title: "Every species",
  description: "Every species you can choose for your Alienbook profile: its traits, and how many people chose it.",
  alternates: { canonical: "/species" },
};
export default function Page() { return <SpeciesLibrary />; }
