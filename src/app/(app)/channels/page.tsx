import type { Metadata } from "next";
import { CourseLinks } from "@/features/seo/first";
import { AcademyHome } from "@/features/academy/AcademyHome";

export const metadata: Metadata = {
  title: "Free Courses on UFOs, Space and the Ancient World",
  description: "Free courses on the disclosure record, investigating UAP cases, the science of first contact, the night sky, the ancient world and the star lineages. Tradition and evidence side by side, every lesson with its sources.",
  alternates: { canonical: "/channels" },
};

export const revalidate = 3600;
export default function ChannelsPage() {
  return <AcademyHome first={<CourseLinks />} />;
}
