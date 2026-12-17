// Minimum age gate at sign-up (Terms §1: 16, higher where local law requires). Pure, so it is unit tested.
export const MIN_AGE = 16;

/** Whole years between an ISO date (YYYY-MM-DD) and `today`; null when the date is invalid or in the future. */
export function ageOn(birth: string, today: Date = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  const ty = today.getUTCFullYear(), tm = today.getUTCMonth() + 1, td = today.getUTCDate();
  let age = ty - y;
  if (tm < mo || (tm === mo && td < d)) age--;
  if (age < 0 || age > 120) return null;
  return age;
}
