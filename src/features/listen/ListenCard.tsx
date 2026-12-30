"use client";
// The player at the top of an article, a lesson or a document. While it plays it stays in view, marks the part being
// read on the page ([data-part] inside [data-listen]) and keeps it in sight.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Headphones, Loader2, Pause, Play, RotateCcw, RotateCw, ScanEye } from "lucide-react";
import { canSpeak, check, estimate, hydrate, lastPlace, RATES, seek, setFollow, setRate, setVoice, skipWait, toggle, useListen, type Item } from "./player";
import { voiceLabel } from "./voices";

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const minutes = (s: number) => `${Math.max(1, Math.round(s / 60))} min`;
const small = "flex h-11 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-bold transition-colors";

/** Marks the part being read, and scrolls to it unless the reader has just scrolled somewhere else. */
function useMark(item: Item, active: boolean, part: number, follow: boolean) {
  const at = active ? item.parts[part]?.at : undefined;
  useEffect(() => {
    if (at === undefined) return;
    const e = document.querySelector<HTMLElement>(`[data-listen="${CSS.escape(item.key)}"] [data-part="${CSS.escape(at)}"]`);
    if (!e) return;
    e.setAttribute("data-reading", "");
    if (follow && Date.now() - lastScroll > 6000) {
      const card = document.querySelector<HTMLElement>("[data-listen-card]");
      e.style.scrollMarginTop = `${(card ? parseFloat(getComputedStyle(card).top) || 0 : 0) + (card?.offsetHeight ?? 0) + 24}px`;   // just under the player
      e.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    return () => e.removeAttribute("data-reading");
  }, [at, item.key, follow]);
  useEffect(() => {
    if (!active) return;
    const hand = () => { lastScroll = Date.now(); };
    window.addEventListener("wheel", hand, { passive: true }); window.addEventListener("touchmove", hand, { passive: true });
    return () => { window.removeEventListener("wheel", hand); window.removeEventListener("touchmove", hand); };
  }, [active]);
}
let lastScroll = 0;

export function ListenCard({ item, color = "var(--ab-accent)", extra, className = "" }: { item: Item; color?: string; extra?: ReactNode; className?: string }) {
  const s = useListen();
  const active = s.item?.key === item.key && s.status !== "idle";
  const loading = active && s.status === "loading", playing = active && s.status === "playing";
  const recorded = s.known[item.key];
  const length = useMemo(() => estimate(item), [item]);
  const [again, setAgain] = useState(false);   // known only on this device, so it is read after the first paint
  useEffect(() => { hydrate(); void check(item); }, [item]);
  useEffect(() => { setAgain(lastPlace(item.key) > 0); }, [item.key, active]);
  useMark(item, active && !loading, s.part, s.follow);
  const error = !active && s.item?.key === item.key ? s.error : "";
  const device = active ? s.mode === "device" : !recorded;
  const dur = active ? s.dur : recorded || length, t = active ? s.t : 0;
  const line = error || (loading ? s.note || "Getting ready…" : active && s.note ? s.note
    : active ? item.parts.slice(0, s.part + 1).reverse().find((p) => p.kind === "h")?.text.replace(/\.$/, "") ?? item.from
    : `${minutes(dur / s.rate)}${again ? " · picks up where you stopped" : recorded ? " · AI studio voice" : ""}`);
  return (
    <section aria-label="Listen" data-listen-card
      className={`${active ? "sticky top-[110px] z-10 md:top-[60px]" : ""} rounded-2xl border border-ab-line bg-ab-bg p-3 ${className}`}>
      <style>{`[data-reading]{background:color-mix(in srgb,${color} 9%,transparent);box-shadow:0 0 0 8px color-mix(in srgb,${color} 9%,transparent);border-radius:6px;transition:background-color .3s,box-shadow .3s}`}</style>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => toggle(item)} disabled={loading} aria-label={playing ? "Pause" : active ? "Resume" : "Listen"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-black transition-transform active:scale-95" style={{ background: color }}>
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : playing ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[15px] font-bold leading-5 text-ab-text">{active ? null : <Headphones aria-hidden className="h-4 w-4" />}<span className="truncate">{active ? item.title : "Listen"}</span></p>
          <p role="status" className={`text-[13px] leading-[18px] ${error ? "text-ab-danger" : "text-ab-muted"} ${loading || error ? "" : "truncate"}`}>{line}</p>
        </div>
        {loading && s.note && canSpeak() ? <button type="button" onClick={skipWait} className={`${small} shrink-0 border border-ab-line2 text-ab-text hover:bg-ab-text/[0.06]`}>Start now</button> : null}
        {active && !loading ? (
          <div className="flex shrink-0">
            <button type="button" onClick={() => seek(s.t - 15)} aria-label="Back 15 seconds" className="flex h-11 w-11 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><RotateCcw className="h-5 w-5" /></button>
            <button type="button" onClick={() => seek(s.t + 15)} aria-label="Forward 15 seconds" className="flex h-11 w-11 items-center justify-center rounded-full text-ab-text hover:bg-ab-text/[0.08]"><RotateCw className="h-5 w-5" /></button>
          </div>
        ) : null}
      </div>
      {active && !loading ? (
        <>
          <div className="mt-1 flex items-center gap-2 font-mono text-[12px] tabular-nums text-ab-muted">
            <span>{clock(t)}</span>
            <input type="range" min={0} max={Math.max(1, dur)} step={1} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label="Position" aria-valuetext={`${clock(t)} of ${clock(dur)}`}
              className="h-6 min-w-0 flex-1 cursor-pointer" style={{ accentColor: color }} />
            <span>{device ? "~" : ""}{clock(dur)}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => setRate(RATES[(RATES.indexOf(s.rate) + 1) % RATES.length])} aria-label={`Speed ${s.rate}. Change speed`} className={`${small} min-w-[56px] text-ab-text hover:bg-ab-text/[0.08]`}>{s.rate}×</button>
            <button type="button" onClick={() => setFollow(!s.follow)} aria-pressed={s.follow} className={`${small} ${s.follow ? "text-ab-ink" : "text-ab-muted"} hover:bg-ab-text/[0.08]`}><ScanEye className="h-4 w-4" />Follow</button>
            {device && s.voices.length > 1 ? (
              <select value={s.voice} onChange={(e) => setVoice(e.target.value)} aria-label="Voice" className="h-9 min-w-0 max-w-[150px] rounded-full border border-ab-line2 bg-ab-bg px-2 text-[13px] text-ab-text">
                {s.voices.map((v) => <option key={v.voiceURI || v.name} value={v.name}>{voiceLabel(v.name)}</option>)}
              </select>
            ) : null}
            {extra ? <span className="ml-auto">{extra}</span> : null}
          </div>
        </>
      ) : null}
      {extra && (!active || loading) ? <div className="mt-1 flex justify-end">{extra}</div> : null}
    </section>
  );
}
