"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, X } from "lucide-react";
import { AliGlyph } from "@/components/brand/AliGlyph";
import { AliError, transcribe, type Answer } from "./api";
import { hush, record, say, type Recording } from "./voice";

type Phase = "listening" | "thinking" | "speaking" | "paused";
const SAY: Record<Phase, string> = { listening: "Listening", thinking: "Thinking", speaking: "Speaking. Tap to interrupt", paused: "Tap to talk" };

/** A spoken conversation: listen, think, answer aloud, listen again, until it is closed. The words also land in the chat. */
export function VoiceMode({ ask, step, left, onClose }: {
  ask: (message: string) => Promise<Answer>; step: string | null; left: number | null; onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("listening");
  const [note, setNote] = useState<string | null>(null);
  const [heard, setHeard] = useState("");
  const rec = useRef<Recording | null>(null), alive = useRef(true), running = useRef(false), ring = useRef<HTMLSpanElement>(null);
  const askRef = useRef(ask); askRef.current = ask;

  const loop = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const pause = (why: string | null) => { if (alive.current) { setPhase("paused"); setNote(why); } };
    try {
      while (alive.current) {
        setPhase("listening"); setNote(null);
        let r: Recording;
        try { r = await record({ autoStop: true, level: (n) => { if (ring.current) ring.current.style.transform = `scale(${1 + n * 0.7})`; } }); }
        catch { pause("Alienbook can't use the microphone. Allow it in your browser and tap to try again."); return; }
        if (!alive.current) { r.cancel(); return; }
        rec.current = r;
        const sound = await r.result;
        rec.current = null;
        if (!alive.current) return;
        if (!sound) { pause("I didn't hear anything."); return; }
        setPhase("thinking");
        const words = await transcribe(sound);
        if (!alive.current) return;
        if (!words) { pause("I didn't catch that."); return; }
        setHeard(words);
        const a = await askRef.current(words);
        if (!alive.current) return;
        setPhase("speaking");
        await say(a.id, a.reply);
        if (a.quota && a.quota.left < 1) { if (alive.current) onClose(); return; }
      }
    } catch (e) {
      if (e instanceof AliError && e.code === "daily_limit") { if (alive.current) onClose(); return; }
      pause((e as Error).message);
    } finally { running.current = false; }
  }, [onClose]);

  useEffect(() => {
    alive.current = true;
    void loop();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", key);
    return () => { alive.current = false; rec.current?.cancel(); hush(); document.removeEventListener("keydown", key); };
  }, [loop, onClose]);

  const tap = () => { if (phase === "paused") void loop(); else if (phase === "speaking") hush(); else if (phase === "listening") rec.current?.stop(); };
  return (
    <div role="dialog" aria-modal="true" aria-label="Voice conversation with Ali" className="fixed inset-0 z-[80] flex flex-col items-center bg-ab-bg px-6 pb-[calc(28px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))]">
      <p className="text-center text-[13px] leading-5 text-ab-muted">Ali&apos;s voice is made by AI. Your recording is turned into text and not kept.</p>
      <div className="flex min-h-0 w-full max-w-[520px] flex-1 flex-col items-center justify-center text-center">
        <button type="button" autoFocus onClick={tap} aria-label={SAY[phase]} className="relative flex h-52 w-52 items-center justify-center rounded-full">
          <span ref={ring} aria-hidden className={`absolute inset-4 rounded-full bg-ab-accent/20 transition-transform duration-100 ${phase === "speaking" || phase === "thinking" ? "motion-safe:animate-pulse" : ""}`} />
          <AliGlyph size={136} still={phase === "paused"} />
        </button>
        <p role="status" className="mt-8 flex items-center gap-2 text-[20px] font-bold text-ab-text">{phase === "paused" ? <Mic className="h-5 w-5" /> : null}{phase === "thinking" && step ? step : SAY[phase]}</p>
        {note ? <p className="mt-2 text-[15px] leading-6 text-ab-text2">{note}</p> : heard ? <p dir="auto" className="mt-2 line-clamp-3 text-[15px] leading-6 text-ab-muted">“{heard}”</p> : <p className="mt-2 text-[15px] leading-6 text-ab-muted">Just speak. I answer when you pause.</p>}
      </div>
      {left !== null ? <p className="mb-3 text-[13px] text-ab-muted">{left} {left === 1 ? "request" : "requests"} left today</p> : null}
      <button type="button" onClick={onClose} className="flex h-12 items-center gap-2 rounded-full border border-ab-line2 px-6 text-[16px] font-bold text-ab-text hover:bg-ab-text/[0.06]"><X className="h-5 w-5" />End</button>
    </div>
  );
}
