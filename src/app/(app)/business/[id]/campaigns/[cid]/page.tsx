import type { Metadata } from "next";
import { CampaignDetail } from "@/features/business/CampaignDetail";
export const metadata: Metadata = { title: "Campaign", robots: { index: false, follow: false } };
export default function Page() { return <CampaignDetail />; }
