import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { ReportsView } from "@/features/admin/ReportsView";
export const metadata: Metadata = { title: "Reports" };
export default function AdminReportsPage() {
  return <Suspense fallback={<CenterSpinner />}><ReportsView /></Suspense>;
}
