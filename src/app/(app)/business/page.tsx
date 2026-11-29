import type { Metadata } from "next";
import { BusinessHome } from "@/features/business/BusinessHome";
export const metadata: Metadata = { title: "Business", robots: { index: false, follow: false } };
export default function Page() { return <BusinessHome />; }
