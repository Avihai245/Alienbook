import type { Metadata } from "next";
import { AudiencesView } from "@/features/business/AudiencesView";
export const metadata: Metadata = { title: "Audiences", robots: { index: false, follow: false } };
export default function Page() { return <AudiencesView />; }
