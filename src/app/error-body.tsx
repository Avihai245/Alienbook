"use client";
import { useEffect } from "react";
import { logClientEvent } from "@/lib/api";
import { isChunkError, reloadForNewBuild } from "@/lib/chunkReload";

/** Shared by the root and the (app) error boundaries. */
export function ErrorBody({ error, reset, inShell }: { error: Error & { digest?: string }; reset: () => void; inShell?: boolean }) {
  useEffect(() => { if (isChunkError(error) && reloadForNewBuild()) return; void logClientEvent("error", (error.message || "render error").slice(0, 120), undefined, error.digest); }, [error]);
  // `relative z-10` keeps the content above the root layout's fixed background layer.
  return (
    <main className={`relative z-10 min-h-screen ${inShell ? "border-ab-line md:border-x" : ""}`}>
      <div className="mx-auto max-w-[380px] px-6 py-20">
        <h1 className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Something went wrong</h1>
        <p className="mt-2 text-[15px] text-ab-muted">The page hit an unexpected error. It has been reported.</p>
        <button onClick={reset} className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent transition-colors hover:bg-ab-accent-hover">Try again</button>
      </div>
    </main>
  );
}
