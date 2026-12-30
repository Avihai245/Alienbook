"use client";
import { readArrival } from "./arrival";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const field = "h-14 rounded-xl border border-white/30 bg-black/60 px-4 text-[17px] text-white placeholder:text-white/55 focus:border-[#d3f82b] focus:outline-none focus:ring-1 focus:ring-[#d3f82b]";
export type DateParts = { d: string; m: string; y: string };
export const readParts = (p: DateParts) => readArrival(`${p.y}-${p.m.padStart(2, "0")}-${p.d.padStart(2, "0")}`);

/** Day, month and year as three plain fields: quicker than a calendar for a date far back. */
export function DateFields({ value, onChange, invalid }: { value: DateParts; onChange: (v: DateParts) => void; invalid: boolean }) {
  const num = (v: string, n: number) => v.replace(/\D/g, "").slice(0, n);
  const name = "mb-1.5 block text-[14px] font-semibold text-white/80";
  return (
    <>
      <label className="block"><span className={name}>Day</span><input value={value.d} onChange={(e) => onChange({ ...value, d: num(e.target.value, 2) })} inputMode="numeric" autoComplete="off" placeholder="14" aria-invalid={invalid} className={`${field} w-[72px]`} /></label>
      <label className="block"><span className={name}>Month</span><select value={value.m} onChange={(e) => onChange({ ...value, m: e.target.value })} aria-invalid={invalid} className={`${field} w-[148px] [color-scheme:dark]`}><option value="">Month</option>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label>
      <label className="block"><span className={name}>Year</span><input value={value.y} onChange={(e) => onChange({ ...value, y: num(e.target.value, 4) })} inputMode="numeric" autoComplete="off" placeholder="1990" aria-invalid={invalid} className={`${field} w-[96px]`} /></label>
    </>
  );
}
