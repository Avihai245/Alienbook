// "1947-06-24" → "24 Jun 1947"; "2026-07" → "Jul 2026"; "2008" → "2008". Pure, so it can be unit tested.
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function eventDate(d: string): string {
  const [y, m, day] = d.split("-");
  if (!m) return y;
  const mon = M[Number(m) - 1] ?? "";
  return day ? `${Number(day)} ${mon} ${y}` : `${mon} ${y}`;
}
