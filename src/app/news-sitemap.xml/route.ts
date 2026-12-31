import { env } from "@/lib/env";
import { newsSitemap } from "@/features/seo/xml";
import { newestStories } from "@/features/seo/stories";

export const revalidate = 600;
export async function GET() {
  return new Response(newsSitemap(env.siteUrl, await newestStories(1000)), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
