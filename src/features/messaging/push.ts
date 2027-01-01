"use client";
// Phone and desktop notifications (Web Push): chat, activity and the daily reminder. The push is empty: the browser
// maker's push service learns only that something arrived, and public/sw.js shows one fixed line. Off until the being turns it on.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
/** iPhone and iPad give websites notifications only after "Add to Home Screen". */
export const needsHomeScreen = () => {
  if (typeof navigator === "undefined") return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !window.matchMedia("(display-mode: standalone)").matches;
};
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

async function publicKey(): Promise<string | null> {
  const { data, error } = await supabase().rpc("push_public_key");
  return error ? null : (data as string | null);
}

export async function enablePush(): Promise<"on" | "denied"> {
  // The permission question comes first: browsers only show it right after a tap.
  if ((await Notification.requestPermission()) !== "granted") return "denied";
  const key = await publicKey();
  if (!key) throw new Error("Notifications aren't ready yet. Try again later.");
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }));
  const { error } = await supabase().rpc("save_push", { _endpoint: sub.endpoint });
  if (error) { await sub.unsubscribe().catch(() => undefined); throw new Error(error.message); }
  return "on";
}

/** Also runs before signing out, so the next being on this device never gets the last one's notifications. */
export async function disablePush(): Promise<void> {
  if (!supported()) return;
  const sub = await current().catch(() => null);
  if (!sub) return;
  await supabase().rpc("drop_push", { _endpoint: sub.endpoint }).then(() => undefined, () => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

export type PushState = "hidden" | "home-screen" | "off" | "on" | "denied";
export function usePush() {
  const [state, setState] = useState<PushState>("hidden");
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!supported()) return needsHomeScreen() ? "home-screen" : "hidden";
      if (Notification.permission === "denied") return "denied";
      const sub = Notification.permission === "granted" ? await current() : null;
      if (sub) { void supabase().rpc("save_push", { _endpoint: sub.endpoint }).then(() => undefined, () => undefined); return "on"; }
      return (await publicKey()) ? "off" : "hidden";
    })().then((s) => { if (alive) setState(s as PushState); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const enable = useCallback(async () => { const r = await enablePush(); setState(r); return r; }, []);
  const disable = useCallback(async () => { await disablePush(); setState("off"); }, []);
  return { state, enable, disable };
}
