import type { Metadata } from "next";
import { MoreView } from "@/features/discovery/MoreView";
export const metadata: Metadata = { title: "More", description: "Everything on Alienbook, plus About and our policies.", alternates: { canonical: "/more" } };
export default function MorePage() { return <MoreView />; }
