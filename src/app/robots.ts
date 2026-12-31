import type { MetadataRoute } from "next";
import { env } from "@/lib/env";
import { NOT_LAUNCHED } from "@/components/shell/nav";

export default function robots(): MetadataRoute.Robots {
  const privateAreas = ["/admin", "/messages", "/settings", "/notifications", "/bookmarks", "/lists", "/history", "/auth", "/onboarding", "/follow", ...NOT_LAUNCHED];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privateAreas },
      // AI search crawlers may read public transmissions and profiles (same rules as search engines).
      { userAgent: ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot", "Google-Extended"], allow: ["/", "/post/", "/profile/", "/communities/", "/wire/", "/atlas/", "/channels/", "/about"], disallow: privateAreas },
    ],
    sitemap: [`${env.siteUrl}/sitemap.xml`, `${env.siteUrl}/news-sitemap.xml`],
    host: env.siteUrl,
  };
}
