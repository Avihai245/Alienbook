import type { Metadata } from "next";
import { Suspense } from "react";
import { AppealView } from "@/features/legal/AppealView";
export const metadata: Metadata = { title: "Appeal a decision", robots: { index: false } };
export default function AppealPage() { return <Suspense><AppealView /></Suspense>; }
