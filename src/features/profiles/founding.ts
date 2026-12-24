// Member numbers (profiles.member_no, given once in sign-up order and never changed). The first 1,000 members are
// founding members. Guides and test accounts have no number. Until the column exists the lookups return null and
// nothing is shown.
export const FOUNDING_LIMIT = 1000;

/** "Founding member · No. 9", or "Member No. 1,204" after the first thousand. */
export function memberLabel(n: number | null | undefined): string | null {
  if (!n || n < 1) return null;
  return n <= FOUNDING_LIMIT ? `Founding member · No. ${n.toLocaleString("en-US")}` : `Member No. ${n.toLocaleString("en-US")}`;
}
export const isFounding = (n: number | null | undefined) => !!n && n >= 1 && n <= FOUNDING_LIMIT;

/** What a member posts when they share their profile. */
export function shareLine(n: number | null | undefined): string {
  return isFounding(n) ? `I'm founding member No. ${n!.toLocaleString("en-US")} of Alienbook, the network for disclosure, ancient records and the night sky.` : "I'm on Alienbook, the network for disclosure, ancient records and the night sky.";
}
