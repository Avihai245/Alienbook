// Maps database / API errors to calm, human copy. Raw messages are only shown when the database
// raised a deliberate, user-facing exception (our triggers/RPCs word those for people).
export type AppError = { code: string; message: string; retryable: boolean };

type PgLike = { code?: string; message?: string; details?: string | null; hint?: string | null; status?: number };

const USER_FACING = new Set(["PT429", "P0429", "42501", "22023", "22001", "23503", "23505", "P0002", "PT402", "P0402", "28000"]);

export function toAppError(err: unknown): AppError {
  if (!err) return { code: "unknown", message: "Something went wrong. Please try again.", retryable: true };
  if (typeof err === "string") return { code: "unknown", message: err, retryable: true };
  const e = err as PgLike & Error;
  // Already mapped (callers often re-map what an api.ts wrapper threw): keep it.
  if (typeof (err as Partial<AppError>).retryable === "boolean" && typeof e.code === "string" && typeof e.message === "string") return err as AppError;
  const code = e.code ?? "";
  // supabase-js / postgrest-js report a failed fetch as a plain object { code: "", message: "TypeError: Failed to fetch" }.
  if (!code && !e.status && /failed to fetch|networkerror|load failed|fetch failed|network request failed/i.test(`${e.message ?? ""} ${e.details ?? ""}`)) {
    return { code: "network", message: "You're offline or the network dropped. Check your connection and try again.", retryable: true };
  }
  if (code === "PT429" || code === "P0429" || e.status === 429 || /rate_limited/.test(e.message ?? "")) {
    return { code: "rate_limited", message: (e.message ?? "").replace(/^rate_limited:\s*/, "") || "You're going a little fast — try again in a moment.", retryable: true };
  }
  if (code === "28000" || e.status === 401) return { code: "auth", message: "Please sign in to continue.", retryable: false };
  if (code === "42501" && /permission denied/i.test(e.message ?? "")) {
    return { code: "forbidden", message: "You don't have permission to do that.", retryable: false };
  }
  if (USER_FACING.has(code) && e.message) return { code, message: e.message, retryable: code === "PT429" };
  if (e.name === "TypeError" && /fetch/i.test(e.message ?? "")) {
    return { code: "network", message: "You're offline or the network dropped. Check your connection and try again.", retryable: true };
  }
  return { code: code || "unknown", message: "Something went wrong. Please try again.", retryable: true };
}
