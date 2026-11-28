import type { Metadata } from "next";
import { AcademyHome } from "@/features/academy/AcademyHome";

export const metadata: Metadata = {
  title: "Alienbook Academy",
  description: "Courses and lessons on the cosmos, consciousness and every lineage — tradition and evidence, side by side.",
  alternates: { canonical: "/channels" },
};

export default function ChannelsPage() {
  return <AcademyHome />;
}
