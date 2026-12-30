import type { Metadata } from "next";
import { PagesView } from "@/features/pages/PagesView";

export const metadata: Metadata = {
  title: "Official pages",
  description: "The official pages of Alienbook: Alien News, Alien Research, Alien Space and Alien Tech. Follow the subjects you care about.",
  alternates: { canonical: "/pages" },
};

export default function OfficialPages() { return <PagesView />; }
