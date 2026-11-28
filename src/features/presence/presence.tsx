"use client";
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase/client";
import { useAuth } from "@/features/auth/AuthProvider";

// Real presence for the "online now" counter: one random key per connected browser tab. Keys never contain
// a user id, so listeners on this public channel cannot see who is online (security review L-6).
let count = 0;
const listeners = new Set<() => void>();
export function usePresenceCount() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => count, () => 0);
}

export function PresenceTracker() {
  const { user } = useAuth();
  useEffect(() => {
    const key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    const ch = supabase().channel("alienbook:presence", { config: { presence: { key } } });
    ch.on("presence", { event: "sync" }, () => {
      count = Object.keys(ch.presenceState()).length;
      listeners.forEach((l) => l());
    }).subscribe((status) => { if (status === "SUBSCRIBED") void ch.track({ at: Date.now() }); });
    return () => { void supabase().removeChannel(ch); };
  }, [user?.id]);
  return null;
}
