import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { CommunitiesView } from "@/features/admin/CommunitiesView";
export const metadata: Metadata = { title: "Communities" };
export default function AdminCommunitiesPage() {
  return <Suspense fallback={<CenterSpinner />}><CommunitiesView /></Suspense>;
}
