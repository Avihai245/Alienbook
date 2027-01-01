"use client";
import { supabase } from "@/lib/supabase/client";
import { env } from "@/lib/env";
import { toAppError } from "@/lib/errors";
import type { Catalog, Interval, Membership, Tier } from "./plans";

export async function getCatalog(): Promise<Catalog> {
  const { data, error } = await supabase().rpc("membership_catalog");
  if (error) throw toAppError(error);
  return data as Catalog;
}
export async function myMembership(): Promise<Membership | null> {
  const { data, error } = await supabase().rpc("my_membership");
  if (error) throw toAppError(error);
  return data as Membership | null;
}

const SAY: Record<string, string> = {
  auth: "Sign in again, then try once more.", not_on_sale: "This isn't on sale yet.", unavailable: "Payments aren't connected yet. Nothing was charged.",
  account: "This account can't buy right now.", no_membership: "There is no paid plan on this account.",
  age: "Credits can only be bought by people who are 18 or older.", cap: "You have reached the most anybody can spend on credits in 30 days. Nothing was charged.", pack: "This pack is no longer sold.",
};
async function call(body: Record<string, unknown>): Promise<{ url?: string; ok?: boolean }> {
  const token = (await supabase().auth.getSession()).data.session?.access_token;
  let r: Response;
  try {
    r = await fetch(`${env.supabaseUrl}/functions/v1/membership`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: env.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  } catch { throw new Error("Check your connection and try again. Nothing was charged."); }
  const out = (await r.json().catch(() => ({}))) as { url?: string; ok?: boolean; error?: string };
  if (!r.ok) throw new Error(SAY[out.error ?? ""] ?? "Something went wrong. Nothing was charged. Try again in a minute.");
  return out;
}
/** Both leave for a Stripe page. */
export async function openCheckout(tier: Tier, interval: Interval) { const { url } = await call({ action: "checkout", tier, interval }); if (url) window.location.assign(url); }
/** A pack of credits for the game Every World, paid once. */
export async function openCredits(pack: string) { const { url } = await call({ action: "credits", pack }); if (url) window.location.assign(url); }
export async function openPortal() { const { url } = await call({ action: "portal" }); if (url) window.location.assign(url); }
/** Ends a paid plan at once. Runs before an account is deleted, so a deleted account is never charged again. */
export async function endMembership() {
  const m = await myMembership().catch(() => null);
  if (m?.managed) await call({ action: "cancel_now" });
}

export async function myWaitlist(): Promise<Tier[]> {
  const { data, error } = await supabase().from("membership_waitlist").select("tier");
  if (error) throw toAppError(error);
  return (data ?? []).map((r) => (r as { tier: Tier }).tier);
}
export async function setWaitlist(userId: string, tier: Tier, on: boolean) {
  const t = supabase().from("membership_waitlist");
  const { error } = await (on ? t.insert({ user_id: userId, tier }) : t.delete().eq("tier", tier));
  if (error && error.code !== "23505") throw toAppError(error);
}
