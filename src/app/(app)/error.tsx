"use client";
import { ErrorBody } from "../error-body";

// Errors in an (app) page render inside the shell, so the navigation stays usable.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorBody error={error} reset={reset} inShell />;
}
