import type { Metadata } from "next";
import { CreditsPage } from "@/features/credits/CreditsPage";

export const metadata: Metadata = { title: "Credits", robots: { index: false } };
export default function Page() { return <CreditsPage />; }
