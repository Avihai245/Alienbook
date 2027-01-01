"use client";
// Notifications on this device, and the two things the account chooses: activity, and a daily reminder at an hour.
import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { supabase } from "@/lib/supabase/client";
import { usePush, type PushState } from "@/features/messaging/push";
import { Help, SectionTitle, ToggleRow } from "@/features/settings/ui";

export type PushPrefs = { social: boolean; daily: boolean; hour: number };
export async function setPushPrefs(p: Partial<PushPrefs>): Promise<PushPrefs> {
  const { data, error } = await supabase().rpc("set_push_prefs", { _social: p.social ?? null, _daily: p.daily ?? null, _hour: p.hour ?? null, _tz: Intl.DateTimeFormat().resolvedOptions().timeZone ?? null });
  if (error) throw new Error(error.message);
  return data as PushPrefs;
}
export async function getPushPrefs(): Promise<PushPrefs | null> {
  const { data, error } = await supabase().rpc("my_push_prefs");
  return error ? null : (data as PushPrefs);
}
/** Turns this device on if it is off. Says why when it cannot. */
export async function ensurePush(push: { state: PushState; enable: () => Promise<"on" | "denied"> }): Promise<boolean> {
  if (push.state === "on") return true;
  if (push.state === "home-screen") { toast("Add Alienbook to your home screen first", "In Safari tap Share, then Add to Home Screen. Open Alienbook from there and turn notifications on."); return false; }
  if (push.state !== "off") { toast("Notifications are blocked", "Allow them for this site in your browser's settings, then come back."); return false; }
  try { if ((await push.enable()) === "on") return true; toast("Notifications stay off"); } catch (e) { toast.error("Couldn't turn on notifications", (e as Error).message); }
  return false;
}
const hourName = (h: number) => new Date(2027, 0, 1, h).toLocaleTimeString("en-US", { hour: "numeric" });

export function PhoneNotifications() {
  const push = usePush(), [prefs, setPrefs] = useState<PushPrefs | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; void getPushPrefs().then((p) => on && setPrefs(p)); return () => { on = false; }; }, []);
  const save = async (p: Partial<PushPrefs>) => {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, ...p }); setBusy(true);
    try { if (p.daily && !(await ensurePush(push))) { setPrefs(before); return; } setPrefs(await setPushPrefs(p)); toast("Saved"); }
    catch (e) { setPrefs(before); toast.error("Couldn't save", (e as Error).message); }
    finally { setBusy(false); }
  };
  const device = async (v: boolean) => { setBusy(true); try { if (v) await ensurePush(push); else await push.disable(); } finally { setBusy(false); } };
  return (
    <>
      <SectionTitle>On this phone or computer</SectionTitle>
      {push.state === "hidden" ? <Help>This browser can&apos;t show notifications from Alienbook.</Help> : <>
        <Help>A notification never shows a name or what was written. We only send email about your account and security.</Help>
        <ToggleRow label="Notifications on this device" sub={push.state === "home-screen" ? "On iPhone, add Alienbook to your home screen first" : push.state === "denied" ? "Blocked in your browser's settings" : "New chat messages, and what you choose below"} checked={push.state === "on"} disabled={busy} onChange={device} />
        {prefs ? <>
          <ToggleRow label="Activity" sub="Replies, likes, mentions, new followers. At most one every five minutes" checked={prefs.social} disabled={busy} onChange={(v) => save({ social: v })} />
          <ToggleRow label="Daily Signal reminder" sub="Once a day, and never after you played. It stops by itself if you don't come back" checked={prefs.daily} disabled={busy} onChange={(v) => save({ daily: v })} />
          {prefs.daily ? (
            <label className="flex items-center justify-between gap-4 px-4 py-3 text-[15px] text-ab-text">Remind me at
              <select value={prefs.hour} disabled={busy} onChange={(e) => save({ hour: Number(e.target.value) })} className="h-11 rounded-xl border border-ab-line2 bg-ab-bg px-3 text-[16px] text-ab-text">
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourName(h)}</option>)}
              </select>
            </label>
          ) : null}
        </> : null}
      </>}
    </>
  );
}
