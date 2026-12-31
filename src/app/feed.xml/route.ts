import { env } from "@/lib/env";
import { rss } from "@/features/seo/xml";
import { newestStories } from "@/features/seo/stories";

export const revalidate = 600;
export async function GET() {
  return new Response(rss(env.siteUrl, await newestStories(80)), { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
