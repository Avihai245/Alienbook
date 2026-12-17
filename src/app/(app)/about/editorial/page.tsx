import type { Metadata } from "next";
import { EditorialPage } from "@/features/legal/AboutPages";

export const metadata: Metadata = { title: "How we write", description: "Alienbook’s editorial standards: how articles are made with AI assistance from public sources, the rules they follow, and how to report a mistake.", alternates: { canonical: "/about/editorial" } };
export default function Page() { return <EditorialPage />; }
