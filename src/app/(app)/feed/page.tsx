import type { Metadata } from "next";
import { FeedView } from "@/features/feed/FeedView";
import { publicFeed } from "@/lib/seo";
export const metadata: Metadata = { title: "Feed", alternates: { canonical: "/" } };
export const revalidate = 120;
export default async function Feed() { return <FeedView initial={await publicFeed().catch(() => [])} />; }
