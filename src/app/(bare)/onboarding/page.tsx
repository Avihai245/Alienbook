import type { Metadata } from "next";
import { Suspense } from "react";
import { Onboarding } from "@/features/auth/Onboarding";
export const metadata: Metadata = { title: "Welcome", robots: { index: false } };
export default function Page() { return <Suspense><Onboarding /></Suspense>; }
