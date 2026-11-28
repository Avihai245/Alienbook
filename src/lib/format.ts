export { formatRelative, useNow } from "@/lib/useNow";

/** Compact counter like X: 999, 1.2K, 12K, 1.2M. */
export function compact(n: number | null | undefined): string {
  const v = Number(n ?? 0);
  if (!Number.isFinite(v) || v <= 0) return v < 0 ? "0" : "";
  if (v < 1000) return String(v);
  if (v < 10_000) return (Math.floor(v / 100) / 10).toFixed(1).replace(/\.0$/, "") + "K";
  if (v < 1_000_000) return Math.floor(v / 1000) + "K";
  if (v < 10_000_000) return (Math.floor(v / 100_000) / 10).toFixed(1).replace(/\.0$/, "") + "M";
  return Math.floor(v / 1_000_000) + "M";
}

export function fullDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", month: "short", day: "numeric", year: "numeric" });
}

export function joinedLabel(iso: string): string {
  return "Joined " + new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function pluralize(n: number, one: string, many = one + "s") {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
