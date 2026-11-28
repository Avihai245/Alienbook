import type { Metadata } from "next";
import { AdsManager } from "@/features/extras/ads/AdsManager";
export const metadata: Metadata = { title: "Ads Manager", robots: { index: false }, alternates: { canonical: "/ads" } };
export default function Ads() { return <AdsManager />; }
