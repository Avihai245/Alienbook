"use client";
// Asked once, inside For you: with nothing known about someone yet, a few taps make the very next page theirs.
import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { INTERESTS } from "./topics";
import { setInterests, useInterests } from "./store";

const KEY = "ab_interests_asked:";

/** True while the question should be on screen: signed in, learning on, nothing chosen, not closed before. */
export function useAskInterests() {
  const uid = useAuth().user?.id;
  const d = useInterests();
  const [closed, setClosed] = useState(true);
  useEffect(() => { try { setClosed(!uid || !!localStorage.getItem(KEY + uid)); } catch { setClosed(true); } }, [uid]);
  const close = () => { try { if (uid) localStorage.setItem(KEY + uid, "1"); } catch { /* private mode */ } setClosed(true); };
  return { ask: !!d && d.on && !d.chosen && !closed, close };
}

export function InterestPicker({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [on, setOn] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await setInterests(Object.fromEntries(on.map((k) => [k, 1]))); toast("For you is now yours", "Change it any time in Settings, under Your interests."); onClose(); onDone(); }
    catch (e) { toast.error("Couldn't save", (e as AppError).message); setBusy(false); }
  };
  return (
    <section aria-labelledby="pick-h" className="ab-card">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="pick-h" className="text-[20px] font-extrabold leading-6 tracking-[-0.01em] text-ab-text">What do you want to see more of?</h2>
          <p className="mt-1 text-[15px] leading-5 text-ab-muted">Pick a few. For you also learns from what you like and read.</p>
        </div>
        <button onClick={onClose} aria-label="Not now" className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ab-muted hover:bg-ab-text/[0.06] hover:text-ab-text"><X className="h-4 w-4" /></button>
      </div>
      <div role="group" aria-labelledby="pick-h" className="mt-3 flex flex-wrap gap-2">
        {INTERESTS.map((t) => {
          const y = on.includes(t.key);
          return <button key={t.key} aria-pressed={y} onClick={() => setOn((x) => (y ? x.filter((k) => k !== t.key) : [...x, t.key]))} className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors ${y ? "bg-ab-accent text-ab-onaccent" : "bg-ab-surf2 text-ab-text hover:bg-ab-line"}`}>{y ? <Check className="h-4 w-4" strokeWidth={3} /> : null}{t.label}</button>;
        })}
      </div>
      <button onClick={save} disabled={!on.length || busy} className="mt-4 inline-flex h-11 min-w-[140px] items-center justify-center rounded-full bg-ab-text px-5 text-[15px] font-bold text-ab-bg transition-opacity disabled:opacity-40">{busy ? <Spinner size={5} /> : "Show me these"}</button>
    </section>
  );
}
