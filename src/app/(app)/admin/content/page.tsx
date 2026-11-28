import type { Metadata } from "next";
import { Suspense } from "react";
import { CenterSpinner } from "@/components/ui/Spinner";
import { ContentView } from "@/features/admin/ContentView";
export const metadata: Metadata = { title: "Content" };
export default function AdminContentPage() {
  return <Suspense fallback={<CenterSpinner />}><ContentView /></Suspense>;
}
