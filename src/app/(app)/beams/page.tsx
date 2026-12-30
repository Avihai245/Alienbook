import type { Metadata } from "next";
import { BeamsFeed } from "@/features/creative/BeamsFeed";

export const metadata: Metadata = { title: "Reels", description: "Short videos from people across Alienbook.", alternates: { canonical: "/beams" } };
export default function Page() { return <BeamsFeed />; }
