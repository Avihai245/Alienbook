// Post-sign-in redirect target. Only same-origin paths are allowed (security review M-8: "/\evil.example",
// "/%09/evil.example" and similar were treated as protocol-relative by browsers). No imports, so it is unit-testable.
const BASE = "https://alienbook.invalid";

export function safeNext(n: string | null | undefined, fallback = "/feed"): string {
  if (!n || n.length > 2048) return fallback;
  let raw = n;
  try { raw = decodeURIComponent(n); } catch { return fallback; }
  // backslashes, control and whitespace characters are never part of a legitimate in-app path
  if (/[\\\u0000-\u001f\u007f\s]/.test(raw) || /[\\\u0000-\u001f\u007f\s]/.test(n)) return fallback;
  if (!n.startsWith("/") || n.startsWith("//") || raw.startsWith("//")) return fallback;
  let u: URL;
  try { u = new URL(n, BASE); } catch { return fallback; }
  if (u.origin !== BASE) return fallback;
  if (u.pathname === "/auth" || u.pathname.startsWith("/auth/")) return fallback;
  return u.pathname + u.search + u.hash;
}
