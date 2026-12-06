import type { Metadata } from "next";
import { AtlasHome } from "@/features/atlas/AtlasHome";

export const metadata: Metadata = {
  title: "The Atlas: lineages, disclosure and 2027",
  description: "Every star lineage and where its story comes from, the full UFO/UAP disclosure record, the official files and footage, and the road to 2027, with every claim labelled.",
  alternates: { canonical: "/atlas" },
};
export default function Page() { return <AtlasHome />; }
