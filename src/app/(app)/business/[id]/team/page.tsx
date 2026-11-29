import type { Metadata } from "next";
import { TeamView } from "@/features/business/TeamView";
export const metadata: Metadata = { title: "Team", robots: { index: false, follow: false } };
export default function Page() { return <TeamView />; }
