import type { Metadata } from "next";
import { StoryArchive } from "@/features/stories/StoryArchive";

export const metadata: Metadata = { title: "Burst archive", robots: { index: false, follow: false } };

export default function StoryArchivePage() {
  return <StoryArchive />;
}
