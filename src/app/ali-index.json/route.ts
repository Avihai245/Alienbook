import { siteIndex } from "@/features/extras/ali/site-index";

// Public content only, built once per deploy. Read by the `ali` Edge Function (see site-index.ts).
export const dynamic = "force-static";
export function GET() { return Response.json({ items: siteIndex() }, { headers: { "Cache-Control": "public, max-age=600", "X-Robots-Tag": "noindex" } }); }
