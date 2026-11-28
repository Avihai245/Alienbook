import type { Metadata } from "next";
import { FeedView } from "@/features/feed/FeedView";
export const metadata: Metadata = { title: "Feed", alternates: { canonical: "/" } };
export default function Feed() { return <FeedView />; }
