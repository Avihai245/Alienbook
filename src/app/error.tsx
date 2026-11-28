"use client";
import { useEffect } from "react";
import { logClientEvent } from "@/lib/api";
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { void logClientEvent("error", (error.message || "render error").slice(0, 120), undefined, error.digest); }, [error]);
  return (
    <main className="mx-auto max-w-[380px] px-6 py-20">
      <p className="text-[31px] font-extrabold leading-9 tracking-[-0.02em] text-ab-text">Something went wrong</p>
      <p className="mt-2 text-[15px] text-ab-muted">The page hit an unexpected error. It has been reported.</p>
      <button onClick={reset} className="mt-7 inline-flex h-11 items-center rounded-full bg-ab-accent px-6 text-[15px] font-bold text-ab-onaccent">Try again</button>
    </main>
  );
}
