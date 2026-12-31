import type { Metadata } from "next";
import { CommunityLinks } from "@/features/seo/first";
import { CommunitiesHome } from "@/features/communities/CommunitiesHome";

export const metadata: Metadata = {
  title: "UFO, Space and Everyday Life Communities",
  description: "Find your people on Alienbook: communities about UFOs, space, ancient history and everyday life. Join the conversation or start your own.",
  alternates: { canonical: "/communities" },
};

export const revalidate = 600;
export default function CommunitiesPage() {
  return <CommunitiesHome first={<CommunityLinks />} />;
}
