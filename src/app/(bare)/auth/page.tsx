import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthScreen } from "@/features/auth/AuthScreen";
export const metadata: Metadata = { title: { absolute: "Tune In — Alienbook" }, robots: { index: false } };
export default function AuthPage() { return <Suspense><AuthScreen /></Suspense>; }
