"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Headphones, Pause, Play, SkipBack, SkipForward, Square, Eye } from "lucide-react";
import { cleanText } from "./content";

/**
 * Solo narration with the browser's own voices (Web Speech API, speechSynthesis): everything runs on
 * the device, nothing is sent to a server. The design's Conversation mode and studio voices need an
 * AI script and a voice service, which do not exist, so they are not offered.
 */

type Chunk = { p: number; text: string };
export type NarrationStatus = "idle" | "playing" | "paused";
const RATES = [0.85, 1, 1.15, 1.3] as const;

function readPref(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function writePref(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* ignore */ } }

/** Sentence-sized chunks: long utterances get cut off in some browsers, and pausing restarts a chunk. */
function toChunks(paras: string[]): Chunk[] {
  const out: Chunk[] = [];
  paras.forEach((raw, p) => {
    const text = cleanText(raw).replace(/\s+/g, " ").trim();
    const sentences = text.match(/[^.!?…]+(?:[.!?…]+["”’)\]]*|$)\s*/g) ?? [text];
    let buf = "";
    for (const s of sentences) {
      if (buf && (buf + s).length > 220) { out.push({ p, text: buf.trim() }); buf = ""; }
      buf += s;
    }
    if (buf.trim()) out.push({ p, text: buf.trim() });
  });
  return out;
}

export function useNarration(paras: string[]) {
  const chunks = useMemo(() => toChunks(paras), [paras]);
  const [supported, setSupported] = useState<boolean | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceName, setVoiceName] = useState("");
  const [rate, setRateState] = useState(1);
  const [follow, setFollowState] = useState(true);
  const [status, setStatus] = useState<NarrationStatus>("idle");
  const [idx, setIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const token = useRef(0);
  const idxRef = useRef(0);
  const rateRef = useRef(1);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const voiceCount = useRef(0);
  const statusRef = useRef<NarrationStatus>("idle");
  const setStat = (s: NarrationStatus) => { statusRef.current = s; setStatus(s); };
  const setAt = (i: number) => { idxRef.current = i; setIdx(i); };

  useEffect(() => {
    const ok = typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
    setSupported(ok);
    const r = Number(readPref("ab_pod_rate"));
    if ((RATES as readonly number[]).includes(r)) { rateRef.current = r; setRateState(r); }
    if (readPref("ab_pod_follow") === "0") setFollowState(false);
    if (!ok) return;
    const synth = window.speechSynthesis;
    const tokenRef = token;
    const load = () => {
      const all = synth.getVoices();
      const en = all.filter((v) => /^en([-_]|$)/i.test(v.lang));
      const list = en.length ? en : all;
      setVoices(list);
      voiceCount.current = list.length;
      const saved = readPref("ab_pod_voice");
      const pick = list.find((v) => v.name === saved) ?? list.find((v) => v.default) ?? list.find((v) => v.localService) ?? list[0] ?? null;
      voiceRef.current = pick;
      setVoiceName(pick?.name ?? "");
    };
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => {
      synth.removeEventListener?.("voiceschanged", load);
      tokenRef.current++;
      try { synth.cancel(); } catch { /* ignore */ }
    };
  }, []);

  const speak = useCallback((i: number) => {
    const synth = window.speechSynthesis;
    const tok = ++token.current;
    setError(null);
    if (i >= chunks.length) { try { synth.cancel(); } catch { /* ignore */ } setStat("idle"); setAt(0); return; }
    setAt(i);
    setStat("playing");
    const go = () => {
      if (tok !== token.current) return;
      const u = new SpeechSynthesisUtterance(chunks[i].text);
      u.rate = rateRef.current;
      if (voiceRef.current) { u.voice = voiceRef.current; u.lang = voiceRef.current.lang; } else u.lang = "en-US";
      let started = false;
      const fail = () => {
        token.current++;
        try { synth.cancel(); } catch { /* ignore */ }
        setStat("idle");
        setError(voiceCount.current > 1 ? "Your browser couldn't play this voice. Try another one, or read along." : "Your browser couldn't play a voice. Read along instead.");
      };
      u.onstart = () => { started = true; };
      u.onend = () => { if (tok === token.current) speak(i + 1); };
      u.onerror = (e) => {
        if (tok !== token.current || e.error === "interrupted" || e.error === "canceled") return;
        fail();
      };
      synth.speak(u);
      // A browser without a working voice may accept the utterance and never start it.
      setTimeout(() => { if (tok === token.current && !started && !synth.speaking) fail(); }, 6000);
      // Some engines start paused after a cancel; make sure the queue runs.
      if (synth.paused) synth.resume();
    };
    if (synth.speaking || synth.pending) { synth.cancel(); setTimeout(go, 60); } else go();
  }, [chunks]);

  const halt = () => { token.current++; try { window.speechSynthesis.cancel(); } catch { /* ignore */ } };
  const toggle = () => {
    if (!supported) return;
    if (statusRef.current === "playing") { halt(); setStat("paused"); }
    else speak(idxRef.current);
  };
  const stop = () => { halt(); setStat("idle"); setAt(0); };
  const jumpPara = (dir: -1 | 1) => {
    const cur = chunks[idxRef.current]?.p ?? 0;
    const target = Math.min(Math.max(cur + dir, 0), paras.length - 1);
    const i = chunks.findIndex((c) => c.p === target);
    if (i < 0) return;
    if (statusRef.current === "playing") speak(i); else setAt(i);
  };
  const restartIfPlaying = () => { if (statusRef.current === "playing") speak(idxRef.current); };
  const setRate = (r: number) => { rateRef.current = r; setRateState(r); writePref("ab_pod_rate", String(r)); restartIfPlaying(); };
  const setVoice = (name: string) => {
    voiceRef.current = voices.find((v) => v.name === name) ?? null;
    setVoiceName(name);
    writePref("ab_pod_voice", name);
    restartIfPlaying();
  };
  const setFollow = (on: boolean) => { setFollowState(on); writePref("ab_pod_follow", on ? "1" : "0"); };

  const para = status === "idle" ? -1 : chunks[idx]?.p ?? -1;
  const pct = chunks.length ? Math.round(((status === "idle" ? 0 : idx) / chunks.length) * 100) : 0;
  return { supported, voices, voiceName, setVoice, rate, setRate, follow, setFollow, status, para, pct, error, toggle, stop, jumpPara, total: paras.length };
}

export type Narration = ReturnType<typeof useNarration>;

const pill = (on: boolean) => `h-7 rounded-full px-3 text-[12px] font-bold transition-colors ${on ? "bg-ab-text text-ab-bg" : "text-ab-muted hover:text-ab-text"}`;
const iconBtn = "flex h-9 w-9 items-center justify-center rounded-full text-ab-text transition-colors hover:bg-ab-text/[0.08]";

/** The design's lesson player card (M:2287-2303), limited to what the browser can do on its own. */
export function NarrationPlayer({ n, color, textSize }: { n: Narration; color: string; textSize: ReactNode }) {
  const active = n.status !== "idle";
  if (n.supported === false) {
    return (
      <div className="mb-6 overflow-hidden rounded-2xl border border-ab-line bg-ab-bg/90">
        <div className="flex items-center gap-3 p-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ab-surf2 text-ab-muted"><Headphones className="h-5 w-5" strokeWidth={1.75} /></span>
          <div className="min-w-0 flex-1"><p className="text-[15px] font-bold text-ab-text">Listening isn&apos;t available here</p><p className="text-[12px] leading-4 text-ab-muted">This browser can&apos;t read text aloud. Read along, or open the lesson in another browser to listen.</p></div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-ab-line px-3 py-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-ab-muted">Text size</span>
          {textSize}
        </div>
      </div>
    );
  }
  const voice = n.voices.find((v) => v.name === n.voiceName);
  const statusText = n.error ?? (n.status === "playing" ? `Part ${n.para + 1} of ${n.total}` : n.status === "paused" ? `Paused · part ${n.para + 1} of ${n.total}` : `${voice ? voice.name : "Browser voice"} · tap play`);
  return (
    <section aria-label="Listen to this lesson" className={`${active ? "sticky top-[107px] z-10 md:top-[54px]" : ""} mb-6 overflow-hidden rounded-2xl border border-ab-line bg-ab-bg/90 backdrop-blur-xl`}>
      <div className="flex items-center gap-3 p-3">
        <button onClick={n.toggle} disabled={n.supported === null} aria-label={n.status === "playing" ? "Pause lesson" : n.status === "paused" ? "Resume lesson" : "Play lesson"}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ab-accent text-ab-onaccent transition-colors hover:bg-ab-accent-hover disabled:opacity-50">
          {n.status === "playing" ? <Pause className="h-5 w-5" fill="currentColor" strokeWidth={2} /> : <Play className="h-5 w-5" fill="currentColor" strokeWidth={2} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-ab-text">Listen to this lesson</p>
          <p className={`truncate text-[12px] ${n.error ? "text-ab-danger" : "text-ab-muted"}`}>{statusText}</p>
        </div>
        {active ? (
          <div className="flex items-center gap-1">
            <button onClick={() => n.jumpPara(-1)} aria-label="Previous paragraph" className={iconBtn}><SkipBack className="h-4 w-4" strokeWidth={2} /></button>
            <button onClick={() => n.jumpPara(1)} aria-label="Next paragraph" className={iconBtn}><SkipForward className="h-4 w-4" strokeWidth={2} /></button>
            <button onClick={n.stop} aria-label="Stop" className={iconBtn}><Square className="h-4 w-4" strokeWidth={2} /></button>
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ab-line px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ab-muted">Format</span>
        <div className="flex items-center gap-0.5">
          <button disabled title="Conversation needs an AI script and a voice service that aren't connected yet" className={`${pill(false)} cursor-not-allowed opacity-50 hover:text-ab-muted`}>
            Conversation<span className="sr-only"> (not available yet)</span>
          </button>
          <button aria-pressed className={pill(true)}>Solo</button>
        </div>
      </div>
      {n.voices.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ab-line px-3 py-1.5">
          <label htmlFor="lesson-voice" className="text-[11px] font-semibold uppercase tracking-wider text-ab-muted">Voice</label>
          <select id="lesson-voice" value={n.voiceName} onChange={(e) => n.setVoice(e.target.value)}
            className="h-8 max-w-[200px] rounded-full border border-ab-line2 bg-ab-bg px-2 text-[12px] text-ab-text">
            {n.voices.map((v) => <option key={v.voiceURI || v.name} value={v.name}>{v.name}{v.localService ? "" : " (online)"}</option>)}
          </select>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-ab-line px-3 py-1.5">
        <button onClick={() => n.setFollow(!n.follow)} aria-pressed={n.follow}
          className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition-colors ${n.follow ? "bg-ab-accent/20 text-ab-ink" : "bg-ab-surf2 text-ab-muted"}`}>
          <Eye className="h-3.5 w-3.5" strokeWidth={2} />Follow along
        </button>
        <span className="ml-auto">{textSize}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-ab-line px-3 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ab-muted">Speed</span>
        <div className="flex gap-0.5">
          {RATES.map((r) => <button key={r} onClick={() => n.setRate(r)} aria-pressed={n.rate === r} className={`${pill(n.rate === r)} px-2.5`}>{r === 1 ? "1×" : `${r}×`}</button>)}
        </div>
      </div>
      <div className="h-[3px] bg-ab-line" aria-hidden><div className="h-full transition-all" style={{ width: `${n.pct}%`, background: color }} /></div>
    </section>
  );
}

/** The hero's "Listen" pill (M:2283). */
export function ListenPill({ n }: { n: Narration }) {
  if (!n.supported) return null;
  const playing = n.status === "playing";
  return (
    <button onClick={n.toggle} className="ml-auto flex h-9 items-center gap-1.5 rounded-full border border-white/30 px-4 text-[14px] font-bold text-white transition-colors hover:bg-white/10">
      {playing ? <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden /> : <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
      {playing ? "Pause" : n.status === "paused" ? "Resume" : "Listen"}
    </button>
  );
}
