import { FeedView } from "@/features/feed/FeedView";
import { publicFeed } from "@/lib/seo";
export const revalidate = 120;
export default async function Home() { return <FeedView initial={await publicFeed().catch(() => [])} />; }
