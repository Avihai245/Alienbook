"use client";
// /settings/interests: everything For you has learned, in plain words, and every way to change it.
import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CenterSpinner } from "@/components/ui/Spinner";
import { toast } from "@/components/ui/toast";
import type { AppError } from "@/lib/errors";
import { Help, SectionTitle, SettingsPage, ToggleRow } from "@/features/settings/ui";
import { resetInterests, setInterestLearning, setInterests, useInterests, type Choice, type Interests } from "./store";

type T = Interests["topics"][number];
export function learned(t: Pick<T, "choice" | "score">): string {
  if (t.choice === 1) return "You asked for more";
  if (t.choice === -1) return "You asked for less";
  return t.score >= 0.4 ? "You like this a lot" : t.score >= 0.15 ? "You seem to like this" : t.score <= -0.15 ? "You seem less interested" : "Nothing learned yet";
}

export function InterestsSettings() {
  const d = useInterests();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const run = async (f: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await f(); if (ok) toast(ok); } catch (e) { toast.error("Couldn't save", (e as AppError).message); } finally { setBusy(false); }
  };
  const topics = d ? [...d.topics].sort((a, b) => b.score - a.score) : [];
  const btn = (on: boolean) => `flex h-11 w-11 items-center justify-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-ab-accent text-ab-onaccent" : "bg-ab-surf2 text-ab-text2 hover:text-ab-text"}`;
  const choose = (t: T, c: Choice) => run(() => setInterests({ [t.key]: t.choice === c ? 0 : c }));
  return (
    <SettingsPage title="Your interests" sub="Settings">
      {!d ? <CenterSpinner /> : (
        <>
          <ToggleRow label="Learn what I like" checked={d.on} disabled={busy} onChange={(v) => run(() => setInterestLearning(v), v ? "For you is learning again" : "For you no longer follows your interests")}
            sub="For you, Beams and suggestions follow what you like, save, share, answer and read, and show less of what you mark as not interesting. We keep a daily total per subject, not a list of what you read. Only you can see it, and it is never used for ads." />
          {d.on ? (
            <>
              <SectionTitle>Subjects</SectionTitle>
              <ul>
                {topics.map((t) => (
                  <li key={t.key} className="flex items-center gap-2 px-4 py-2">
                    <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-ab-text">{t.label}</span><span className="block text-[13px] leading-[18px] text-ab-muted">{learned(t)}</span></span>
                    <button onClick={() => choose(t, 1)} disabled={busy} aria-pressed={t.choice === 1} aria-label={`More ${t.label}`} className={btn(t.choice === 1)}><ThumbsUp className="h-5 w-5" strokeWidth={1.9} /></button>
                    <button onClick={() => choose(t, -1)} disabled={busy} aria-pressed={t.choice === -1} aria-label={`Less ${t.label}`} className={btn(t.choice === -1)}><ThumbsDown className="h-5 w-5" strokeWidth={1.9} /></button>
                  </li>
                ))}
              </ul>
              <Help>Tap a choice again to let For you decide.</Help>
              <div className="px-4 pt-3"><button onClick={() => setAsk(true)} disabled={busy} className="h-11 rounded-full border border-ab-line2 px-5 text-[15px] font-bold text-ab-text hover:bg-ab-text/[0.04]">Start over</button></div>
            </>
          ) : null}
          <ConfirmDialog open={ask} onClose={() => setAsk(false)} title="Start over?" confirmLabel="Start over"
            body="For you forgets your choices and everything it learned so far, and starts learning again from today. Your likes and saved posts stay."
            onConfirm={() => run(resetInterests, "For you starts fresh")} />
        </>
      )}
    </SettingsPage>
  );
}
