import type { Metadata } from "next";
import { Suspense } from "react";
import { NewGathering } from "@/features/gatherings/NewGathering";

export const metadata: Metadata = { title: "Host a gathering", robots: { index: false } };
export default function Page() { return <Suspense><NewGathering /></Suspense>; }
