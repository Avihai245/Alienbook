import type { Metadata } from "next";
import { CampaignsView } from "@/features/business/CampaignsView";
export const metadata: Metadata = { title: "Campaigns", robots: { index: false, follow: false } };
export default function Page() { return <CampaignsView />; }
