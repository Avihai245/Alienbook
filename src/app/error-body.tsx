"use client";
import { useEffect } from "react";
import { logClientEvent } from "@/lib/api";
import { Lost, lostMain } from "@/components/ui/Lost";
import { isChunkError, reloadForNewBuild } from "@/lib/chunkReload";

/** Shared by the root and the (app) error boundaries. */
export function ErrorBody({ error, reset, inShell }: { error: Error & { digest?: string }; reset: () => void; inShell?: boolean }) {
  useEffect(() => { if (isChunkError(error) && reloadForNewBuild()) return; void logClientEvent("error", (error.message || "render error").slice(0, 120), undefined, error.digest); }, [error]);
  return (
    <Lost who="mantis" inShell={!!inShell} title="Something went wrong." body="The page hit an unexpected error. It has been reported.">
      <button onClick={reset} className={lostMain}>Try again</button>
    </Lost>
  );
}
