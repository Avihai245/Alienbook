"use client";
// "When did you arrive?" The date is worked out in the browser and sent nowhere. Only sharing puts it in a link.
import { useState, type FormEvent } from "react";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { ArrivalCard } from "./ArrivalCard";
import { arrivalFile, readArrival, shareText, type Arrival } from "./arrival";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const field = "h-14 rounded-xl border border-white/30 bg-black/60 px-4 text-[17px] text-white placeholder:text-white/55 focus:border-[#d3f82b] focus:outline-none focus:ring-1 focus:ring-[#d3f82b]";

export function ArrivalForm({ button = "Open my arrival file" }: { button?: string }) {
  const [d, setD] = useState(""); const [m, setM] = useState(""); const [y, setY] = useState("");
  const [error, setError] = useState(""); const [a, setA] = useState<Arrival | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const at = readArrival(`${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`);
    if (!at) { setError("Enter a real date between 1900 and today."); return; }
    setError(""); setA(arrivalFile(at));
  };
  return (
    <div>
      <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2.5">
        <label className="block"><span className="mb-1.5 block text-[14px] font-semibold text-white/80">Day</span><input value={d} onChange={(e) => setD(e.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" autoComplete="off" placeholder="14" aria-invalid={!!error} className={`${field} w-[72px]`} /></label>
        <label className="block"><span className="mb-1.5 block text-[14px] font-semibold text-white/80">Month</span><select value={m} onChange={(e) => setM(e.target.value)} aria-invalid={!!error} className={`${field} w-[148px] [color-scheme:dark]`}><option value="">Month</option>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></label>
        <label className="block"><span className="mb-1.5 block text-[14px] font-semibold text-white/80">Year</span><input value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="1990" aria-invalid={!!error} className={`${field} w-[96px]`} /></label>
        <button type="submit" className="h-14 rounded-full bg-[#d3f82b] px-7 text-[17px] font-bold text-black hover:bg-[#c2e620]">{button}</button>
      </form>
      <p role={error ? "alert" : undefined} className={`mt-3 text-[14px] ${error ? "font-semibold text-[#ff8d99]" : "text-white/65"}`}>{error || "Worked out on your device. We don't keep the date."}</p>
      <div aria-live="polite">
        {a ? (
          <div className="mt-10">
            <ArrivalCard key={a.date} a={a} />
            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 [&_button]:text-white [&_button]:border-white/40">
              <ShareButton url={`${siteUrl()}/arrival/${a.date}`} text={shareText(a)} label="Share my file" />
              <p className="text-[14px] text-white/65">The link shows the date you entered.</p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
