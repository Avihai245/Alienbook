import type { Metadata } from "next";
import { InvoiceView } from "@/features/business/InvoiceView";
export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };
export default function Page() { return <InvoiceView />; }
