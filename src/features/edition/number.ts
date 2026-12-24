// The Daily Brief's number: No. 1 is 23 December 2026 (UTC), and the number goes up by one every UTC day.
// Shared by the edition page (server) and the cards that point to it (browser).
const DAY = 86_400_000;
export const FIRST_EDITION = Date.UTC(2026, 11, 23);

export function editionNumber(now = new Date()): number {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(1, Math.floor((day - FIRST_EDITION) / DAY) + 1);
}
