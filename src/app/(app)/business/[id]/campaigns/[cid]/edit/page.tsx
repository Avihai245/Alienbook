import type { Metadata } from "next";
import { CampaignEditor } from "@/features/business/CampaignEditor";
export const metadata: Metadata = { title: "Edit campaign", robots: { index: false, follow: false } };
export default function Page() { return <CampaignEditor />; }
