/** Keep what was already chosen today if it still exists, otherwise choose something not yet read. Pure, unit tested. */
export function choose<T extends { ref: string }>(kept: string | undefined, pool: T[], unread: (x: T) => boolean, offset = 0): T | undefined {
  const same = kept ? pool.find((x) => x.ref === kept) : undefined; if (same) return same;
  const open = pool.filter(unread), from = open.length ? open : pool;
  return from.length ? from[((offset % from.length) + from.length) % from.length] : undefined;
}
