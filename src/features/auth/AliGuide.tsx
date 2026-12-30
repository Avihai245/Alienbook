"use client";
// Ali beside you while you set up: one line about this step, the questions people ask here, and a voice that reads it if you
// want. The answers are written in advance, so they are instant, cost nothing and are always the same true ones.
import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";

export type Help = { q: string; a: string };
const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
function speak(text: string) {
  const s = window.speechSynthesis;
  s.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US"; u.rate = 1.02;
  s.speak(u);
}

export function AliGuide({ line, help, voice, onVoice }: { line: string; help: Help[]; voice: boolean; onVoice: (on: boolean) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [able, setAble] = useState(false);
  useEffect(() => setAble(canSpeak()), []);
  useEffect(() => setOpen(null), [line]);
  const said = open === null ? line : help[open]?.a ?? line;
  useEffect(() => {
    if (!voice || !canSpeak()) return;
    speak(said);
    return () => window.speechSynthesis.cancel();
  }, [said, voice]);
  return (
    <section aria-label="Ali, your guide" className="rounded-3xl border border-ab-line2 bg-ab-text/[0.03] p-4">
      <div className="flex items-start gap-3">
        <AliGlyph size={40} />
        <p aria-live="polite" className="min-h-11 min-w-0 flex-1 self-center text-[15px] leading-[22px] text-ab-text">{said}</p>
        {able ? <button type="button" aria-pressed={voice} aria-label={voice ? "Stop reading aloud" : "Let Ali read this aloud"} onClick={() => onVoice(!voice)}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors ${voice ? "bg-ab-accent text-ab-onaccent" : "text-ab-text hover:bg-ab-text/[0.08]"}`}>{voice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button> : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {help.map((h, i) => (
          <button key={h.q} type="button" aria-pressed={open === i} onClick={() => setOpen(open === i ? null : i)}
            className={`min-h-11 rounded-full border px-3 text-left text-[13px] sm:px-4 sm:text-[14px] font-semibold transition-colors ${open === i ? "border-ab-accent bg-ab-accent/10 text-ab-text" : "border-ab-line2 text-ab-text2 hover:bg-ab-text/[0.06]"}`}>{h.q}</button>
        ))}
      </div>
    </section>
  );
}
