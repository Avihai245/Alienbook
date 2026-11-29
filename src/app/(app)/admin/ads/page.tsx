import type { Metadata } from "next";
import { AdsAdminView } from "@/features/admin/ads/AdsAdminView";
export const metadata: Metadata = { title: "Advertisers & campaigns", robots: { index: false, follow: false } };
export default function Page() { return <AdsAdminView />; }
