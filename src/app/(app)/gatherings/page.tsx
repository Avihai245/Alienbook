import type { Metadata } from "next";
import { GatheringsPage } from "@/features/gatherings/GatheringsPage";

export const metadata: Metadata = {
  title: "Gatherings",
  description: "Meditation circles, full-moon calls and meetups of every lineage on Alienbook.",
  alternates: { canonical: "/gatherings" },
};
export default function Page() { return <GatheringsPage />; }
