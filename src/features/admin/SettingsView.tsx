"use client";
import { useMemo, useState } from "react";
import { Lock } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { useAdmin } from "./AdminShell";
import { listSettings, updateSetting } from "./api";
import { Card, Empty, ErrorBlock, Loading, NoAccess, Pill, ReasonDialog, Section, btnPrimary, fmtDateTime, inputCls, useAsync } from "./ui";
import type { Setting } from "./types";

const GROUPS: { prefix: string; title: string; sub: string }[] = [
  { prefix: "registration.", title: "Registration", sub: "Enforced in the database at sign-up." },
  { prefix: "features.", title: "Feature flags", sub: "Features without a working backend stay off and show an honest “not available” state." },
  { prefix: "limits.", title: "Rate limits", sub: "Per being; enforced by database triggers." },
  { prefix: "content.", title: "Content", sub: "" },
  { prefix: "media.", title: "Media", sub: "" },
  { prefix: "moderation.", title: "Moderation thresholds", sub: "" },
  { prefix: "anomaly.", title: "Attention thresholds", sub: "When the rules on System → Health fire. Each description says what the number means." },
  { prefix: "support.", title: "Support desk", sub: "" },
  { prefix: "security.", title: "Security", sub: "Super admins only." },
];
const label = (key: string) => key.split(".").slice(1).join(".").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function SettingsView() {
  const { can, refresh } = useAdmin();
  const allowed = can("settings");
  const { data, error, reload } = useAsync(() => (allowed ? listSettings() : Promise.resolve(null)), [allowed]);
  const groups = useMemo(() => {
    if (!data) return [];
    const used = new Set<string>();
    const out = GROUPS.map((g) => { const items = data.filter((s) => s.key.startsWith(g.prefix)); items.forEach((s) => used.add(s.key)); return { ...g, items }; });
    // ranking.* overrides are edited on Growth → Exposure model, where min/max/step are validated.
    const rest = data.filter((s) => !used.has(s.key) && !s.key.startsWith("ranking."));
    if (rest.length) out.push({ prefix: "", title: "Other", sub: "", items: rest });
    return out.filter((g) => g.items.length);
  }, [data]);
  if (!allowed) return <NoAccess what="platform settings" />;
  return (
    <div>
      <p className="text-[13px] text-ab-muted">Every change is validated against the setting&apos;s type and written to the audit log with the old and new value.</p>
      <div className="mt-4">
        {error ? <ErrorBlock error={error} onRetry={reload} /> : !data ? <Loading rows={6} /> : data.length === 0 ? <Empty title="No settings" /> : groups.map((g) => (
          <Section key={g.title} title={g.title} sub={g.sub || undefined}>
            <Card className="divide-y divide-ab-line">{g.items.map((s) => <SettingRow key={s.key} s={s} onSaved={async () => { await reload(); if (s.key.startsWith("security.")) await refresh(); }} />)}</Card>
          </Section>
        ))}
      </div>
    </div>
  );
}

function SettingRow({ s, onSaved }: { s: Setting; onSaved: () => Promise<void> }) {
  const [val, setVal] = useState<string>(s.type === "boolean" ? String(s.value) : s.type === "string" ? String(s.value ?? "") : s.type === "number" ? String(s.value) : JSON.stringify(s.value));
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const original = s.type === "boolean" || s.type === "number" ? String(s.value) : s.type === "string" ? String(s.value ?? "") : JSON.stringify(s.value);
  const dirty = val !== original;
  const id = `setting-${s.key.replace(/\./g, "-")}`;
  const parsed = (): unknown => s.type === "boolean" ? val === "true" : s.type === "number" ? Number(val) : s.type === "string" ? val : JSON.parse(val);
  const save = async () => {
    setBusy(true);
    try { await updateSetting(s.key, parsed()); toast("Setting saved", s.key); await onSaved(); }
    catch (e) { toast.error("Couldn't save", (e as Error).message); setVal(original); }
    finally { setBusy(false); }
  };
  const submit = () => (s.key.startsWith("security.") ? setConfirm(true) : void save());
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-[15px] font-bold text-ab-text">{label(s.key)}</label>
          <code className="text-[12px] text-ab-muted">{s.key}</code>
          {s.is_public ? <Pill title="Readable by the app without signing in">public</Pill> : null}
          {!s.editable ? <Pill title="Only super admins can change security settings"><Lock className="h-3 w-3" />super admin</Pill> : null}
        </div>
        {s.description ? <p className="mt-0.5 text-[13px] leading-4 text-ab-muted">{s.description}</p> : null}
        <p className="mt-0.5 text-[11px] text-ab-muted">Updated {fmtDateTime(s.updated_at)}{s.updated_by ? ` by @${s.updated_by}` : ""}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {s.type === "boolean" ? (
          <button id={id} role="switch" aria-checked={val === "true"} disabled={!s.editable || busy}
            onClick={() => { const next = val === "true" ? "false" : "true"; setVal(next); }}
            className={`relative h-7 w-12 rounded-full transition-colors disabled:opacity-50 ${val === "true" ? "bg-ab-accent" : "bg-ab-line2"}`}>
            <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${val === "true" ? "left-[22px]" : "left-0.5"}`} />
            <span className="sr-only">{val === "true" ? "On" : "Off"}</span>
          </button>
        ) : s.type === "number" ? (
          <input id={id} type="number" inputMode="numeric" min={0} step={1} value={val} disabled={!s.editable || busy} onChange={(e) => setVal(e.target.value)} className={`${inputCls} w-[120px]`} />
        ) : (
          <input id={id} value={val} disabled={!s.editable || busy} onChange={(e) => setVal(e.target.value)} className={`${inputCls} w-[220px]`} />
        )}
        {dirty ? <button disabled={busy} onClick={submit} className={btnPrimary}>{busy ? "Saving…" : "Save"}</button> : null}
      </div>
      {confirm ? (
        <ReasonDialog open onClose={() => { setConfirm(false); }} title={`Change ${s.key}?`} confirmLabel="Save security setting" danger hideReason
          body={s.key === "security.require_staff_mfa" ? (val === "true" ? "Staff will need an MFA-verified (aal2) session for every staff action, including you." : "Staff tools will accept password-only (aal1) sessions. Only do this temporarily.") : "This changes a security setting for everyone."}
          onConfirm={save} />
      ) : null}
    </div>
  );
}
