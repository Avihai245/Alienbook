import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const privateAreas = ["/admin", "/messages", "/settings", "/notifications", "/bookmarks", "/history", "/auth", "/onboarding", "/follow", "/creator", "/ads"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privateAreas },
      // AI search crawlers may read public transmissions and profiles (same rules as search engines).
      { userAgent: ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"], allow: ["/", "/post/", "/profile/", "/communities/"], disallow: privateAreas },
    ],
    sitemap: `${env.siteUrl}/sitemap.xml`,
    host: env.siteUrl,
  };
}
