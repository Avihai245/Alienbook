import type { Metadata } from "next";
import { FeedView } from "@/features/feed/FeedView";
import { publicFeed } from "@/lib/seo";
export const metadata: Metadata = { title: "Feed", description: "What people on Alienbook are talking about now: sightings, new files, discoveries in space and in the ground.", alternates: { canonical: "/feed" } };
export const revalidate = 120;
export default async function Feed() { return <FeedView initial={await publicFeed().catch(() => [])} />; }
