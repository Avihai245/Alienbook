// After a deploy, tabs opened on the old build ask for JavaScript chunks that no longer exist ("Loading chunk
// 1234 failed", ChunkLoadError). The fix is to load the new build: reload once, never in a loop.
const KEY = "ab_chunk_reload_at";

export function isChunkError(message: unknown): boolean {
  const e = message as Partial<Error> | null | undefined;
  const m = typeof message === "string" ? message : `${e?.name ?? ""} ${e?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|\b\w{1,2}\[\w{1,3}\] is not a function/i.test(m);
}

/** Reloads the page if it has not done so in the last minute. Returns true when a reload was started. */
export function reloadForNewBuild(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { /* storage blocked: reload anyway, the guard is best effort */ }
  window.location.reload();
  return true;
}
