"use client";
// Credits: the balance a being spends on AI creations. Server rules live in the credits migration; this is a
// small shared store so the menu, the studio and the credits page show the same number.
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase/client";

export type Credits = { balance: number; daily_claimed: boolean; karma_today: number; costs: { portrait: number; scene: number }; daily: number; karma_cap: number };
let state: Credits | null = null;
let loading = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export async function refreshCredits() {
  if (loading) return;
  loading = true;
  try {
    const { data } = await supabase().rpc("my_credits");
    state = (data as Credits | null) ?? null;
    emit();
  } finally { loading = false; }
}
export async function claimDaily(): Promise<number | null> {
  const { data, error } = await supabase().rpc("claim_daily_credits");
  if (error) return null;
  await refreshCredits();
  return data as number;
}
export function useCredits(enabled: boolean) {
  const v = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => null);
  useEffect(() => { if (enabled && !state) void refreshCredits(); }, [enabled]);
  return v;
}
