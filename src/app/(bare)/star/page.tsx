import type { Metadata } from "next";
import { StarPage } from "@/features/star/StarPage";

export const metadata: Metadata = {
  title: "Find your star",
  description: "Starlight takes years to reach us. Enter a day that matters and find the real star whose light set out around then and is reaching you tonight.",
  alternates: { canonical: "/star" },
};
export default function Page() { return <StarPage />; }
