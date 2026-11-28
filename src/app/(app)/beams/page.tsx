import type { Metadata } from "next";
import { BeamsFeed } from "@/features/creative/BeamsFeed";

export const metadata: Metadata = { title: "Beams", description: "Short videos from beings across Alienbook.", alternates: { canonical: "/beams" } };
export default function Page() { return <BeamsFeed />; }
