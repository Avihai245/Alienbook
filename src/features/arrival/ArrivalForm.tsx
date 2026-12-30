"use client";
// "When did you arrive?" The date is worked out in the browser and sent nowhere. Only sharing puts it in a link.
import { useState, type FormEvent } from "react";
import { ShareButton } from "@/features/share/ShareButton";
import { siteUrl } from "@/lib/site";
import { ArrivalCard } from "./ArrivalCard";
import { DateFields, readParts } from "./DateFields";
import { arrivalFile, shareText, type Arrival } from "./arrival";

export function ArrivalForm({ button = "Open my arrival file" }: { button?: string }) {
  const [on, setOn] = useState({ d: "", m: "", y: "" });
  const [error, setError] = useState(""); const [a, setA] = useState<Arrival | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const at = readParts(on);
    if (!at) { setError("Enter a real date between 1900 and today."); return; }
    setError(""); setA(arrivalFile(at));
  };
  return (
    <div>
      <form onSubmit={submit} noValidate className="flex flex-wrap items-end gap-2.5">
        <DateFields value={on} onChange={setOn} invalid={!!error} />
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
