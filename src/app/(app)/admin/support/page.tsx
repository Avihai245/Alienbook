import type { Metadata } from "next";
import { SupportQueue } from "@/features/admin/support/SupportQueue";
export const metadata: Metadata = { title: "Support" };
export default function AdminSupportPage() { return <SupportQueue />; }
