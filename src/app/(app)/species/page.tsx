import type { Metadata } from "next";
import { SpeciesLibrary } from "@/features/avatar/SpeciesLibrary";

export const metadata: Metadata = {
  title: "Lineage library",
  description: "Every Alienbook lineage, its traits, and how many beings belong to it.",
  alternates: { canonical: "/species" },
};
export default function Page() { return <SpeciesLibrary />; }
