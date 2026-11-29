"use client";
import { ErrorBody } from "./error-body";

// Catches errors outside the (app) group (and in the shell itself).
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorBody error={error} reset={reset} />;
}
