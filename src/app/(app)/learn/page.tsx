import type { Metadata } from "next";
import { LearnHome } from "@/features/learn/LearnHome";

export const metadata: Metadata = {
  title: "Learn: daily quests and paths",
  description: "Your daily quest, learning streak and paths through disclosure history, the star lineages, Egypt, the Sumerian tablets, the faiths and raising your energy.",
  alternates: { canonical: "/learn" },
};
export default function Page() { return <LearnHome />; }
