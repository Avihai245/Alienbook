"use client";
import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";
import { logClientEvent } from "@/lib/api";
import { isChunkError, reloadForNewBuild } from "@/lib/chunkReload";

// Sends uncaught errors and Core Web Vitals to public.client_events (no PII, no message bodies).
export function ErrorReporter() {
  useReportWebVitals((m) => { if (["LCP", "CLS", "INP", "TTFB"].includes(m.name)) void logClientEvent("web_vital", m.name, m.value); });
  useEffect(() => {
    let sent = 0;
    const onErr = (e: ErrorEvent) => { if (isChunkError(e.error ?? e.message) && reloadForNewBuild()) return; if (sent++ < 5) void logClientEvent("error", (e.message || "error").slice(0, 120), undefined, (e.filename || "").slice(0, 200)); };
    const onRej = (e: PromiseRejectionEvent) => { if (isChunkError(e.reason) && reloadForNewBuild()) return; if (sent++ < 5) void logClientEvent("error", String((e.reason as Error)?.message ?? e.reason).slice(0, 120), undefined, "unhandledrejection"); };
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}
