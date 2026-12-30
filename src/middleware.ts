import { NextResponse, type NextRequest } from "next/server";
import { MEMBER_COOKIE, openWhileLocked, readLock, waitlistHref } from "@/lib/waitlist-lock";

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
//
// It also holds the site lock: while registration.waitlist_only is on, visitors are sent to /waitlist (src/lib/waitlist-lock.ts).
export const config = {
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],   // every page; not files
};
const HIDDEN = ["/membership", "/creator", "/creators", "/business", "/ads", "/shop", "/dating", "/spaces", "/calls", "/avatar", "/reading"];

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

// Asked at most every 30 seconds per server instance. If the database does not answer, the last answer stands.
let lock = { on: false, at: 0 };
async function locked(): Promise<boolean> {
  if (Date.now() - lock.at > 30_000) lock = { on: (await readLock(SUPABASE_URL, ANON_KEY)) ?? lock.on, at: Date.now() };
  return lock.on;
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const under = (p: string) => path === p || path.startsWith(p + "/");
  const isLocked = !openWhileLocked(path) && (await locked());
  if (isLocked && !req.cookies.has(MEMBER_COOKIE)) {
    const res = NextResponse.redirect(new URL(waitlistHref(path, req.nextUrl.search), req.nextUrl.origin), 307);
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  if (HIDDEN.some(under)) return notFound(req);
  if (!under("/admin")) {
    const res = NextResponse.next();
    // A page made for a member must not be kept by the CDN and handed to the next visitor.
    if (isLocked) res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const token = req.cookies.get("ab_staff")?.value ?? "";
  if (!JWT.test(token) || token.length > 4096) return notFound(req);
  if (!(await isStaff(token))) return notFound(req);
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
