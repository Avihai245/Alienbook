import { env } from "@/lib/env";
import { TRACKER_REVIEWED } from "@/features/atlas/tracker";
import { openRecord } from "@/features/atlas/country";

export const dynamic = "force-static";
export function GET() {
  return Response.json({ name: "The Alienbook Open Record", page: `${env.siteUrl}/open-record`, reviewed: TRACKER_REVIEWED, records: openRecord(env.siteUrl) }, { headers: { "Access-Control-Allow-Origin": "*" } });
}
