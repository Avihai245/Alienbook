import { env } from "@/lib/env";
import { openRecord, toCsv } from "@/features/atlas/country";

export const dynamic = "force-static";
export function GET() {
  // The byte order mark lets Excel read accents correctly.
  return new Response("\ufeff" + toCsv(openRecord(env.siteUrl)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="alienbook-open-record.csv"', "Access-Control-Allow-Origin": "*" } });
}
