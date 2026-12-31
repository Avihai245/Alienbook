// The site lock (setting registration.waitlist_only). While it is on, visitors see /waitlist and only members get the
// rest. This decides which page is shown; who may create an account is decided in the database (private.registration_gate),
// and what a visitor may read through the API is decided by row security, exactly as when the site is open.
// Used by the middleware and in the browser, so no imports.

/** Set by <MemberPass /> while someone is signed in. It only says "show the site", it proves nothing and opens no data. */
export const MEMBER_COOKIE = "ab_in";

/** Pages a visitor can open while the site is locked: the waitlist, signing in, the legal texts they agree to, the open world game, which brings new people in, and the card other sites embed. */
const OPEN = ["/waitlist", "/auth", "/onboarding", "/legal", "/every-world", "/embed"];
export const openWhileLocked = (path: string) => OPEN.some((p) => path === p || path.startsWith(p + "/"));

/** Where a visitor goes instead. An invite or campaign on the address is kept; a member with no cookie yet is sent back to `next`. */
export function waitlistHref(path: string, search: string): string {
  const q = new URLSearchParams(search);
  q.delete("_rsc");
  const rest = q.toString();
  const keep = new URLSearchParams();
  for (const k of ["ref", "utm_source", "utm_campaign"]) { const v = q.get(k); if (v) keep.set(k, v.slice(0, 80)); }
  keep.set("next", path + (rest ? `?${rest}` : ""));
  return `/waitlist?${keep}`;
}

/** Is the lock on? null when the database did not answer. */
export async function readLock(url: string, key: string, timeoutMs = 2000): Promise<boolean | null> {
  if (!url || !key) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(`${url}/rest/v1/app_settings?key=eq.registration.waitlist_only&select=value`, { headers: { apikey: key }, cache: "no-store", signal: ctl.signal });
    if (!r.ok) return null;
    const rows = (await r.json()) as { value: unknown }[];
    return rows[0]?.value === true;
  } catch { return null; } finally { clearTimeout(timer); }
}
