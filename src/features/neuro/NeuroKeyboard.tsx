"use client";
import { useEffect, useReducer, useState } from "react";
import { ArrowBigUp, CornerDownLeft, Delete, X } from "lucide-react";
import { fieldText, isDate, typeInto, type TextField } from "./dom";

const LETTERS = ["1234567890", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOLS = ["1234567890", "@#$%&*()_-", "+=/\\:;\"'~", "<>[]{}|^"];

/** Large on-screen keyboard for the field that has the focus. It types into the page; nothing is sent anywhere. */
export function NeuroKeyboard({ field, onHide }: { field: TextField; onHide: () => void }) {
  const [shift, setShift] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { field.addEventListener("input", redraw); return () => field.removeEventListener("input", redraw); }, [field]);
  useEffect(() => { field.scrollIntoView({ block: "center", behavior: "instant" }); }, [field]);
  const date = isDate(field);
  const type = (t: string | null) => { typeInto(field, t); redraw(); if (shift) setShift(false); };
  const enter = () => {
    if (field instanceof HTMLInputElement) { if (field.form) field.form.requestSubmit(); else onHide(); }
    else type("\n");
  };
  const value = fieldText(field);
  const hidden = field instanceof HTMLInputElement && field.type === "password";
  const name = field.getAttribute("aria-label") || (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.labels?.[0]?.textContent?.trim() || field.placeholder : "") || "Your text";
  const key = "flex h-[54px] min-w-0 items-center justify-center rounded-xl border border-ab-line bg-ab-surf2 text-[21px] font-semibold text-ab-text transition-colors hover:bg-ab-text/[0.14]";
  const rows = date ? ["1234567890"] : symbols ? SYMBOLS : LETTERS;
  return (
    // mousedown is cancelled so that a real click on a key does not take the focus away from the field.
    <div data-neuro-ui role="group" aria-label="On-screen keyboard" onMouseDown={(e) => e.preventDefault()} className="fixed bottom-0 left-0 right-[var(--neuro-rail)] z-[290] border-t border-ab-line bg-ab-bg p-3">
      <div className="mx-auto max-w-[980px]">
        <div className="mb-2 flex items-center gap-3">
          <p className="min-w-0 flex-1 truncate text-[19px] leading-7 text-ab-text" dir="auto">
            {value ? (hidden ? "•".repeat(value.length) : value.slice(-120)) : <span className="text-ab-muted">{date ? "Year, month, day: 1990-05-17" : name}</span>}<span aria-hidden className="ml-0.5 inline-block h-5 w-[2px] translate-y-[3px] bg-ab-ink" />
          </p>
          <button type="button" onClick={onHide} className="flex h-12 shrink-0 items-center gap-2 rounded-full border border-ab-line2 px-5 text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.08]"><X className="h-5 w-5" aria-hidden />Hide</button>
        </div>
        <div className="grid gap-1.5">
          {rows.map((row, i) => (
            <div key={row} className="flex gap-1.5">
              {i === 3 ? <button type="button" aria-label="Shift" aria-pressed={shift} disabled={symbols} onClick={() => setShift((s) => !s)} className={`${key} flex-[1.5] disabled:opacity-40 ${shift ? "!bg-ab-accent !text-ab-onaccent" : ""}`}><ArrowBigUp className="h-6 w-6" aria-hidden /></button> : null}
              {[...row].map((c) => { const k = shift ? c.toUpperCase() : c; return <button key={c} type="button" data-neuro-repeat="once" onClick={() => type(k)} className={`${key} flex-1`}>{k}</button>; })}
              {i === 3 || date ? <button type="button" aria-label="Delete" data-neuro-repeat="always" onClick={() => type(null)} className={`${key} flex-[1.5]`}><Delete className="h-6 w-6" aria-hidden /></button> : null}
            </div>
          ))}
          {date ? null : (
            <div className="flex gap-1.5">
              <button type="button" aria-label={symbols ? "Letters" : "Symbols"} onClick={() => setSymbols((s) => !s)} className={`${key} flex-[1.5] !text-[16px]`}>{symbols ? "abc" : "#+="}</button>
              {["@", ","].map((c) => <button key={c} type="button" onClick={() => type(c)} className={`${key} flex-1`}>{c}</button>)}
              <button type="button" aria-label="Space" data-neuro-repeat="once" onClick={() => type(" ")} className={`${key} flex-[4]`}>space</button>
              {[".", "?"].map((c) => <button key={c} type="button" data-neuro-repeat="once" onClick={() => type(c)} className={`${key} flex-1`}>{c}</button>)}
              <button type="button" aria-label="Enter" onClick={enter} className={`${key} flex-[1.5] !bg-ab-accent !text-ab-onaccent`}><CornerDownLeft className="h-6 w-6" aria-hidden /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
