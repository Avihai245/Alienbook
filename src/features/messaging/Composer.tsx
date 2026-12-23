"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Paperclip, Send, Smile, Trash2, X } from "lucide-react";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { EMOJI_CATEGORIES } from "./format";
import { MAX_ATTACHMENT_BYTES, MAX_VOICE_SECONDS, formatBytes } from "./media";

type SendInput = { text: string; file?: Blob | null; fileName?: string; durationSec?: number };

export function Composer({ initialText, disabled, disabledReason, onSend, onTyping, autoFocus }: {
  initialText?: string; disabled?: boolean; disabledReason?: string; onSend: (i: SendInput) => Promise<void>; onTyping: () => void; autoFocus?: boolean;
}) {
  const [text, setText] = useState(initialText ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [panel, setPanel] = useState(false);
  const [cat, setCat] = useState(0);
  const [rec, setRec] = useState<{ secs: number } | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recorder = useRef<{ mr: MediaRecorder; stream: MediaStream; parts: Blob[]; t0: number; timer: ReturnType<typeof setInterval>; cancel: boolean } | null>(null);

  useEffect(() => { if (initialText) setText(initialText); }, [initialText]);
  useEffect(() => { if (autoFocus) ta.current?.focus(); }, [autoFocus]);
  // Grow the textarea with its content (design: max-h-32).
  useEffect(() => {
    const el = ta.current; if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 128) + "px";
  }, [text]);
  useEffect(() => () => { const r = recorder.current; if (r) { r.cancel = true; clearInterval(r.timer); r.stream.getTracks().forEach((t) => t.stop()); } }, []);

  const canSend = !disabled && (text.trim().length > 0 || !!file);

  const submit = async () => {
    if (!canSend) return;
    const payload = { text: text.trim() ? text : "", file };
    setText(""); setFile(null); setPanel(false);
    try { await onSend(payload); }
    catch (e) {
      const err = e as AppError & Error;
      toast.error("Couldn't send", err.message === "recipient-has-no-key" ? "They haven't set up encryption yet." : err.message || "Try again.");
    }
    ta.current?.focus();
  };

  const pickFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_ATTACHMENT_BYTES) { toast.error("That file is too large", `Attachments can be up to ${formatBytes(MAX_ATTACHMENT_BYTES)}.`); return; }
    setFile(f);
  };

  const insertEmoji = (e: string) => {
    const el = ta.current;
    const start = el?.selectionStart ?? text.length, end = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + e + text.slice(end)).slice(0, 4000);
    setText(next);
    requestAnimationFrame(() => { el?.focus(); const p = start + e.length; el?.setSelectionRange(p, p); });
  };

  const startVoice = async () => {
    if (disabled) return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Voice messages aren't supported in this browser"); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      const state = { mr, stream, parts: [] as Blob[], t0: Date.now(), timer: setInterval(() => {
        const s = Math.floor((Date.now() - state.t0) / 1000);
        setRec({ secs: s });
        if (s >= MAX_VOICE_SECONDS) mr.stop();
      }, 250), cancel: false };
      recorder.current = state;
      mr.ondataavailable = (e) => { if (e.data.size) state.parts.push(e.data); };
      mr.onstop = () => {
        clearInterval(state.timer);
        stream.getTracks().forEach((t) => t.stop());
        const secs = Math.round((Date.now() - state.t0) / 1000);
        recorder.current = null; setRec(null);
        if (state.cancel) return;
        if (secs < 1) { toast("Hold a little longer to record"); return; }
        const blob = new Blob(state.parts, { type: (mr.mimeType || "audio/webm").split(";")[0] });
        onSend({ text: "", file: blob, fileName: "voice-message." + (blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm"), durationSec: Math.max(1, secs) })
          .catch((e) => toast.error("Couldn't send", (e as AppError).message || "Try again."));
      };
      mr.start();
      setRec({ secs: 0 });
    } catch { toast.error("Microphone unavailable", "Allow microphone access to send voice messages."); }
  };
  const stopVoice = () => recorder.current?.mr.stop();
  const cancelVoice = () => { if (recorder.current) { recorder.current.cancel = true; recorder.current.mr.stop(); } };

  const iconBtn = "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-ink hover:bg-ab-accent/10 disabled:opacity-40";

  return (
    <div className="relative border-t border-ab-line px-3 py-3">
      {file ? (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-ab-line px-3 py-1.5 text-[13px] text-ab-text">
          <Paperclip className="h-4 w-4" strokeWidth={1.75} /><span className="min-w-0 flex-1 truncate">{file.name} · {formatBytes(file.size)}</span>
          <button type="button" onClick={() => setFile(null)} aria-label="Remove attachment" className="text-ab-muted"><X className="h-4 w-4" strokeWidth={2} /></button>
        </div>
      ) : null}
      {panel ? (
        <div className="absolute bottom-[68px] left-3 right-3 z-20 flex max-h-[340px] max-w-[520px] flex-col overflow-hidden rounded-2xl border border-ab-line bg-ab-bg shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
          <div className="flex shrink-0 items-center gap-1 border-b border-ab-line p-2">
            <span className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-ab-text text-[13px] font-bold text-ab-bg"><Smile className="h-4 w-4" strokeWidth={2} />Emoji</span>
            <button type="button" onClick={() => setPanel(false)} aria-label="Close emoji picker" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.06]"><X className="h-4 w-4" strokeWidth={2} /></button>
          </div>
          <div role="tablist" aria-label="Emoji categories" className="ab-noscroll flex shrink-0 gap-1 overflow-x-auto px-2 pt-2">
            {EMOJI_CATEGORIES.map(([k, label], i) => (
              <button key={k} type="button" role="tab" aria-selected={cat === i} onClick={() => setCat(i)}
                className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold ${cat === i ? "bg-ab-accent/20 text-ab-ink" : "text-ab-muted hover:bg-ab-text/[0.06]"}`}>{label}</button>
            ))}
          </div>
          <div className="grid flex-1 grid-cols-8 gap-0.5 overflow-y-auto p-2">
            {EMOJI_CATEGORIES[cat][2].split(" ").map((e) => (
              <button key={e} type="button" onClick={() => insertEmoji(e)} aria-label={e} className="flex h-10 items-center justify-center rounded-lg text-[24px] hover:bg-ab-text/[0.08]">{e}</button>
            ))}
          </div>
        </div>
      ) : null}
      {disabled && disabledReason ? <p className="mb-2 px-1 text-[13px] text-ab-muted">{disabledReason}</p> : null}
      <div className="flex items-end gap-1.5">
        <input ref={fileRef} type="file" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={disabled || !!rec} aria-label="Attach a file" className={iconBtn}><Paperclip className="h-5 w-5" strokeWidth={1.75} /></button>
        <button type="button" onClick={() => setPanel((v) => !v)} disabled={disabled || !!rec} aria-label="Emoji" aria-expanded={panel} title="Emoji" className={iconBtn}><Smile className="h-5 w-5" strokeWidth={1.75} /></button>
        <textarea dir="auto" ref={ta} value={text} rows={1} disabled={disabled || !!rec} placeholder="Encrypted message" aria-label="Encrypted message"
          onChange={(e) => { setText(e.target.value.slice(0, 4000)); if (e.target.value) onTyping(); }}
          onPaste={(e) => { const f = Array.from(e.clipboardData.files)[0]; if (f) { e.preventDefault(); pickFile(f); } }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}
          className="max-h-32 min-h-[40px] min-w-0 flex-1 resize-none rounded-2xl border border-ab-line2 bg-ab-surf px-4 py-2 text-[15px] leading-[22px] text-ab-text placeholder:text-ab-muted focus:border-ab-accent focus:outline-none disabled:opacity-60" />
        {rec ? (
          <>
            <button type="button" onClick={cancelVoice} aria-label="Cancel recording" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-danger hover:bg-ab-danger/10"><Trash2 className="h-5 w-5" strokeWidth={1.75} /></button>
            <span className="flex h-10 items-center gap-2 px-1 text-[15px] font-semibold tabular-nums text-ab-text" aria-live="polite">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-ab-danger" />{Math.floor(rec.secs / 60)}:{String(rec.secs % 60).padStart(2, "0")}
            </span>
            <button type="button" onClick={stopVoice} aria-label="Stop and send voice message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover"><Send className="h-[18px] w-[18px]" strokeWidth={2} /></button>
          </>
        ) : canSend ? (
          <button type="button" onClick={() => void submit()} aria-label="Send" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent disabled:opacity-50"><Send className="h-[18px] w-[18px]" strokeWidth={2} /></button>
        ) : (
          <button type="button" onClick={() => void startVoice()} disabled={disabled} aria-label="Record a voice message" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent hover:bg-ab-accent-hover disabled:opacity-50"><Mic className="h-5 w-5" strokeWidth={2} /></button>
        )}
      </div>
    </div>
  );
}
