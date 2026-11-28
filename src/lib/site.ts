import { env } from "@/lib/env";
export function siteUrl() {
  if (typeof window !== "undefined" && window.location?.origin) return window.location.origin;
  return env.siteUrl;
}
export function timeUntil(iso: string, now = Date.now()) {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return "soon";
  const h = Math.floor(ms / 3600_000), m = Math.max(1, Math.floor((ms % 3600_000) / 60_000));
  return h > 0 ? `in ${h}h` : `in ${m}m`;
}
