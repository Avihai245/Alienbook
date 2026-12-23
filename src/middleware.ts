import { NextResponse, type NextRequest } from "next/server";

// Staff console gate (QA-19): anyone who is not staff gets a real HTTP 404 for /admin/*, so the
// console's existence is not revealed and nothing of it is served.
//
// This is NOT the authorization control. The database is: every admin_* RPC checks the caller's
// role and approved second factor itself. The middleware only asks Postgres one question — "does
// the bearer of this token hold a staff role?" (admin_session) — and fails closed on any error.
//
// The `ab_staff` cookie is written by <StaffPass /> for signed-in staff only: Path=/admin,
// SameSite=Strict, Secure on https, short Max-Age. It holds the caller's own Supabase access token
// (the same one the browser already keeps for API calls). The token is never logged here.
//
// Features that have not launched (NOT_LAUNCHED in src/components/shell/nav.ts) answer 404 to everyone, so a direct
// link can never reach a half-built page or a paid tool.
export const config = {
  matcher: ["/admin", "/admin/:path*", "/membership/:path*", "/creator/:path*", "/creators/:path*", "/business/:path*", "/ads/:path*", "/shop/:path*", "/dating/:path*", "/spaces/:path*", "/calls/:path*", "/avatar/:path*", "/reading/:path*"],
};

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const TIMEOUT_MS = 3000;
const JWT = /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/;

function notFound(req: NextRequest) {
  // Rewritten to a path no route matches: `(app)/[...missing]` renders the normal 404 page.
  const url = req.nextUrl.clone();
  url.pathname = "/missing/page";
  url.search = "";
  const res = NextResponse.rewrite(url, { status: 404 });
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

async function isStaff(token: string): Promise<boolean> {
  if (!SUPABASE_URL || !ANON_KEY) return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/admin_session`, {
      method: "POST",
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: ctl.signal,
    });
    return r.status === 200;        // 401 expired/forged token, 403 no staff role, anything else: closed
  } catch {
    return false;                   // timeout or network error: closed
  } finally {
    clearTimeout(timer);
  }
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path !== "/admin" && !path.startsWith("/admin/")) return notFound(req);
  const token = req.cookies.get("ab_staff")?.value ?? "";
  if (!JWT.test(token) || token.length > 4096) return notFound(req);
  if (!(await isStaff(token))) return notFound(req);
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
