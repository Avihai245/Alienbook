"use client";
import { useState } from "react";
import { setReachLimit } from "./api";
import { Field, ReasonDialog, selectCls } from "./ui";

export const REACH_LEVELS: { value: number; label: string; help: string }[] = [
  { value: 0.5, label: "Half reach", help: "Recommended about half as often to beings who don't follow them." },
  { value: 0.25, label: "Quarter reach", help: "Recommended about a quarter as often." },
  { value: 0, label: "Not recommended", help: "Not recommended at all. Followers still see their posts." },
];
export const reachLabel = (m: number | null | undefined) => REACH_LEVELS.find((l) => Math.abs(l.value - (m ?? 1)) < 0.01)?.label ?? `×${m}`;
const DURATIONS: { value: number | null; label: string }[] = [
  { value: 7, label: "7 days" }, { value: 14, label: "14 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }, { value: null, label: "Until lifted" },
];

/** "Reduced reach": the being stays on the network and is told about it; recommendations show them less. */
export function ReachDialog({ open, onClose, id, handle, onDone }: { open: boolean; onClose: () => void; id: string; handle: string; onDone: () => Promise<void> | void }) {
  const [level, setLevel] = useState(0.5);
  const [days, setDays] = useState<number | null>(14);
  return (
    <ReasonDialog open={open} onClose={onClose} title={`Reduce reach of @${handle}`} confirmLabel="Reduce reach" reasonRequired
      reasonLabel="Reason (at least 5 characters; kept in the audit log)"
      body="Their posts are recommended less widely to beings who don't follow them. Followers, the profile and replies are unaffected. The being is notified that their reach is reduced and can appeal."
      onConfirm={async (reason) => { await setReachLimit(id, level, days, reason); await onDone(); }}>
      <Field label="Level" hint={REACH_LEVELS.find((l) => l.value === level)?.help}>
        <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className={`${selectCls} w-full`}>
          {REACH_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </Field>
      <Field label="Duration">
        <select value={days ?? ""} onChange={(e) => setDays(e.target.value === "" ? null : Number(e.target.value))} className={`${selectCls} w-full`}>
          {DURATIONS.map((d) => <option key={d.label} value={d.value ?? ""}>{d.label}</option>)}
        </select>
      </Field>
    </ReasonDialog>
  );
}

export function ReachLiftDialog({ open, onClose, id, handle, onDone }: { open: boolean; onClose: () => void; id: string; handle: string; onDone: () => Promise<void> | void }) {
  return (
    <ReasonDialog open={open} onClose={onClose} title={`Restore full reach of @${handle}`} confirmLabel="Restore full reach" hideReason
      body="Their posts are recommended normally again. The being is notified and the change is written to the audit log."
      onConfirm={async () => { await setReachLimit(id, null, null, null); await onDone(); }} />
  );
}
