import type { Metadata } from "next";
import { KarmaView } from "@/features/discovery/KarmaView";
export const metadata: Metadata = {
  title: "Karma",
  description: "How karma works on Alienbook: you rise by what you give, through seven levels from Dormant to Source.",
  alternates: { canonical: "/karma" },
};
export default function KarmaPage() { return <KarmaView />; }
