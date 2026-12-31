import type { Metadata } from "next";
import { AtlasHome } from "@/features/atlas/AtlasHome";

export const metadata: Metadata = {
  title: "UFO Cases, Files and Timeline: The Record",
  description: "The documented UFO/UAP record since 1947: cases, official files and footage, the timeline of hearings and releases, the star lineages and where each story comes from, and 2027 Watch. Every entry labelled.",
  alternates: { canonical: "/atlas" },
};
export default function Page() { return <AtlasHome />; }
