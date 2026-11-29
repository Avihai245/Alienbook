import type { Metadata } from "next";
import { RevenueView } from "@/features/admin/ads/RevenueView";
export const metadata: Metadata = { title: "Revenue", robots: { index: false, follow: false } };
export default function Page() { return <RevenueView />; }
