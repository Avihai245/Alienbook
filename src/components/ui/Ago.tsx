"use client";
import { useSyncExternalStore } from "react";
import { formatRelative, useNow } from "@/lib/useNow";

const never = () => () => undefined;
/** False while the server's HTML is being hydrated, true from the first client render after it. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

/**
 * A live relative time ("5m") that is safe in cached server HTML. The page may have been rendered minutes ago, so the
 * server's text can differ from the reader's clock: the difference is accepted during hydration, then the element is
 * replaced once with the reader's own time (React never patches text it was told not to compare).
 */
export function Ago({ iso, title }: { iso: string; title?: boolean }) {
  const now = useNow();
  const hydrated = useHydrated();
  return (
    <time key={hydrated ? "live" : "server"} suppressHydrationWarning dateTime={iso} title={title && hydrated ? new Date(iso).toLocaleString() : undefined}>
      {formatRelative(iso, now)}
    </time>
  );
}
