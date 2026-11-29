"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/features/auth/AuthProvider";
import { toast } from "@/components/ui/toast";
import { saveNotificationPrefs } from "@/lib/api";
import type { AppError } from "@/lib/errors";
import type { NotificationPreferences } from "@/lib/types";
import { Help, SectionTitle, SettingsPage, ToggleRow } from "./ui";

const DEFAULTS: NotificationPreferences = { follows: true, reactions: true, replies: true, mentions: true, reposts: true, messages: true, communities: true };
const ROWS: { key: keyof NotificationPreferences; label: string; sub: string }[] = [
  { key: "follows", label: "New followers", sub: "Someone follows you, asks to follow you, or approves your request" },
  { key: "reactions", label: "Resonance and activations", sub: "Someone resonates with or activates your transmission" },
  { key: "replies", label: "Replies", sub: "Someone replies to your transmission or your reply" },
  { key: "mentions", label: "Mentions", sub: "Someone mentions your @handle" },
  { key: "reposts", label: "Reposts and quotes", sub: "Someone reposts or quotes your transmission" },
  { key: "messages", label: "Direct messages", sub: "New messages in your conversations" },
  { key: "communities", label: "Communities", sub: "Join requests approved and other community updates" },
];

/** /settings/notifications — notification_preferences (enforced server-side in private.notify). */
export function NotificationSettings() {
  const { user, profile, refreshProfile } = useAuth();
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULTS);
  const [saving, setSaving] = useState<string | null>(null);
  useEffect(() => { if (profile) setPrefs({ ...DEFAULTS, ...(profile.notification_preferences ?? {}) }); }, [profile]);

  const toggle = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!user) return;
    setPrefs((p) => ({ ...p, [key]: value }));
    setSaving(key);
    try { await saveNotificationPrefs(user.id, { [key]: value }); void refreshProfile(); toast("Saved"); }
    catch (e) { setPrefs((p) => ({ ...p, [key]: !value })); toast.error("Couldn't save", (e as AppError).message); }
    finally { setSaving(null); }
  };

  return (
    <SettingsPage title="Notifications" sub="Preferences">
      <SectionTitle first>Notify me about</SectionTitle>
      <Help>These control the notifications you see in Alienbook. Turning one off stops new notifications of that kind; existing ones stay. Beings you muted or blocked never notify you. Notices from Alienbook about your account, your reports and your support requests are always delivered.</Help>
      {ROWS.map((r) => <ToggleRow key={r.key} label={r.label} sub={r.sub} checked={prefs[r.key]} disabled={saving === r.key} onChange={(v) => toggle(r.key, v)} />)}
      <SectionTitle>Push and email</SectionTitle>
      <Help>Alienbook doesn&apos;t send push or email notifications yet — notifications appear in the app, live, while it&apos;s open. We only email you about your account and security (for example sign-in confirmations and password resets). You can install Alienbook on your phone or computer from your browser&apos;s menu (“Install app” / “Add to Home Screen”).</Help>
    </SettingsPage>
  );
}
