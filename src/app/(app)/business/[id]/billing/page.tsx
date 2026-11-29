import type { Metadata } from "next";
import { BillingView } from "@/features/business/BillingView";
export const metadata: Metadata = { title: "Billing", robots: { index: false, follow: false } };
export default function Page() { return <BillingView />; }
