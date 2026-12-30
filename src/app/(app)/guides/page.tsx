import type { Metadata } from "next";
import { GuidesView } from "@/features/guides/GuidesView";

export const metadata: Metadata = {
  title: "The Guides",
  description: "Meet the Guides of Alienbook: three orders of higher beings who walk with humanity through the sky, the record and the inner flow. Characters on automated accounts, written with AI.",
  alternates: { canonical: "/guides" },
};

export default function GuidesPage() { return <GuidesView />; }
