import type { Metadata } from "next";
import { Spaces } from "@/features/creative/Spaces";

export const metadata: Metadata = { title: "Spaces", description: "Live audio rooms on Alienbook are coming soon.", alternates: { canonical: "/spaces" } };
export default function Page() { return <Spaces />; }
