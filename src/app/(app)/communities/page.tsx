import type { Metadata } from "next";
import { CommunitiesHome } from "@/features/communities/CommunitiesHome";

export const metadata: Metadata = {
  title: "Communities",
  description: "Gather your tribe on Alienbook. Discover communities by topic, join the conversation or start your own.",
  alternates: { canonical: "/communities" },
};

export default function CommunitiesPage() {
  return <CommunitiesHome />;
}
