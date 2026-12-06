import type { Metadata } from "next";
import { HorizonView } from "@/features/atlas/HorizonView";

export const metadata: Metadata = { title: "Horizon 2027: what's scheduled, what's claimed, how to prepare", description: "Disclosure law, the Pentagon file releases and the 2027 predictions, kept clearly apart, plus six ways to prepare.", alternates: { canonical: "/atlas/2027" } };
export default function Page() { return <HorizonView />; }
