import type { Metadata } from "next";
import { AcademyHome } from "@/features/academy/AcademyHome";

export const metadata: Metadata = {
  title: "Alienbook Academy",
  description: "Free courses on the disclosure record, investigating UAP cases, the science of first contact, the night sky, the ancient world and the star lineages. Tradition and evidence side by side, every lesson with its sources.",
  alternates: { canonical: "/channels" },
};

export default function ChannelsPage() {
  return <AcademyHome />;
}
