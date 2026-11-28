import type { Metadata } from "next";
import { Suspense } from "react";
import { FollowView } from "@/features/discovery/FollowView";
export const metadata: Metadata = { title: "Who to follow", robots: { index: false } };
export default function FollowPage() { return <Suspense><FollowView /></Suspense>; }
