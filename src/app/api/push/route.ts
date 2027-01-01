// What kind of notification just arrived, for public/sw.js: { kind, count } and nothing else. The caller proves which device
// it is with the device's own push address, which only that browser, its maker and our database know.
import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
const no = (status: number) => NextResponse.json({ kind: null }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null, endpoint = body?.endpoint;
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !endpoint.startsWith("https://")) return no(400);
  const r = await fetch(`${env.supabaseUrl}/rest/v1/rpc/push_peek`, {
    method: "POST", headers: { apikey: env.supabaseAnonKey, Authorization: `Bearer ${env.supabaseAnonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ _endpoint: endpoint }), cache: "no-store", signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!r?.ok) return no(502);
  const j = (await r.json().catch(() => null)) as { kind?: string; count?: number | null } | null;
  return j?.kind ? NextResponse.json({ kind: j.kind, count: j.count ?? null }, { headers: { "Cache-Control": "no-store" } }) : no(404);
}
