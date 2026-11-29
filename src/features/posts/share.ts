"use client";
import { toast } from "@/components/ui/toast";

/** True when the browser offers the system share sheet (mostly phones; checked at call time, never during SSR). */
export function canNativeShare(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/** Opens the system share sheet. Resolves false when unavailable or failed; a cancelled sheet is not an error. */
export async function nativeShare(data: { url: string; title?: string; text?: string }): Promise<boolean> {
  if (!canNativeShare()) return false;
  try { await navigator.share(data); return true; }
  catch (e) { return (e as DOMException)?.name === "AbortError"; }
}

export async function copyLink(url: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(url); toast("Copied to clipboard"); return true; }
  catch { toast.error("Couldn't copy the link"); return false; }
}
