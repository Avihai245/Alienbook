import type { Metadata } from "next";
import { KarmaView } from "@/features/discovery/KarmaView";
export const metadata: Metadata = {
  title: "Frequency",
  description: "Your karma and frequency level on Alienbook — from 3D Dormant to 12D Source — and how karma flows.",
  alternates: { canonical: "/karma" },
};
export default function KarmaPage() { return <KarmaView />; }
