"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { rpc } from "@/features/extras/shared/api";

export type Objective = "awareness" | "traffic" | "engagement" | "conversions" | "followers";
export type CampaignStatus = "draft" | "pending" | "active" | "paused" | "ended" | "rejected";
export type Creative = { id: string; headline: string | null; body: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null; media_url: string | null };
export type Campaign = {
  id: string; name: string; objective: Objective; status: CampaignStatus; daily_budget_cents: number; lifetime_budget_cents: number;
  start_date: string | null; end_date: string | null; created_at: string;
  ad_creatives: Creative[]; ad_targeting: { species: string[] } | null; ad_reviews: { decision: string; reason: string | null } | null;
};
export type Stats = { impressions: number; reach: number; clicks: number; conversions: number; spend_cents: number };

const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);

/** Own campaigns only (RLS: owners and admins read). */
export async function listMyCampaigns(): Promise<Campaign[]> {
  const { data, error } = await supabase().from("ad_campaigns")
    .select("id,name,objective,status,daily_budget_cents,lifetime_budget_cents,start_date,end_date,created_at,ad_creatives(id,headline,body,cta_label,destination_url,in_app_target,media_url),ad_targeting(species),ad_reviews(decision,reason)")
    .order("created_at", { ascending: false });
  if (error) throw toAppError(error);
  return (data ?? []).map((c) => {
    const r = c as unknown as Campaign & { ad_targeting: unknown; ad_reviews: unknown };
    return { ...r, ad_targeting: one(r.ad_targeting as Campaign["ad_targeting"]), ad_reviews: one(r.ad_reviews as Campaign["ad_reviews"]) };
  });
}

async function ensureAccount(userId: string, name: string): Promise<string> {
  const sb = supabase();
  const { data, error } = await sb.from("ad_accounts").select("id").eq("owner_id", userId).maybeSingle();
  if (error) throw toAppError(error);
  if (data) return (data as { id: string }).id;
  const ins = await sb.from("ad_accounts").insert({ owner_id: userId, name: name.slice(0, 80) || "My ad account" }).select("id").single();
  if (ins.error) throw toAppError(ins.error);
  return (ins.data as { id: string }).id;
}

export type Draft = {
  objective: Objective; species: string | null; brand: string; headline: string; body: string; url: string; cta: string;
  dailyCents: number; days: number;
};

/** Creates account (if needed) → campaign (always a draft) → creative → targeting. Status is server-owned. */
export async function createCampaign(userId: string, d: Draft): Promise<string> {
  const sb = supabase();
  const accountId = await ensureAccount(userId, d.brand);
  const start = new Date(); const end = new Date(start.getTime() + d.days * 864e5);
  const c = await sb.from("ad_campaigns").insert({
    account_id: accountId, owner_id: userId, name: (d.brand || d.headline).slice(0, 80), objective: d.objective,
    daily_budget_cents: d.dailyCents, lifetime_budget_cents: d.dailyCents * d.days, start_date: start.toISOString(), end_date: end.toISOString(),
  }).select("id").single();
  if (c.error) throw toAppError(c.error);
  const id = (c.data as { id: string }).id;
  const isPath = d.url.startsWith("/");
  const cr = await sb.from("ad_creatives").insert({
    campaign_id: id, owner_id: userId, format: "feed", headline: d.headline, body: d.body || null, cta_label: d.cta || null,
    destination_url: isPath ? null : d.url || null, in_app_target: isPath ? d.url : null,
  });
  if (cr.error) { await sb.from("ad_campaigns").delete().eq("id", id); throw toAppError(cr.error); }
  const t = await sb.from("ad_targeting").insert({ campaign_id: id, owner_id: userId, species: d.species ? [d.species] : [] });
  if (t.error) throw toAppError(t.error);
  return id;
}

export async function deleteCampaign(id: string) {
  const { error } = await supabase().from("ad_campaigns").delete().eq("id", id);
  if (error) throw toAppError(error);
}
export const submitForReview = (id: string) => rpc<{ ok: boolean; status: CampaignStatus; serving: boolean }>("ad_submit_for_review", { _campaign: id });
export const setPaused = (id: string, paused: boolean) => rpc<{ ok: boolean; status: CampaignStatus }>("ad_set_paused", { _campaign: id, _paused: paused });
export async function campaignStats(id: string): Promise<Stats> {
  const r = await rpc<Stats[] | Stats>("ad_campaign_stats", { _campaign: id });
  return (Array.isArray(r) ? r[0] : r) ?? { impressions: 0, reach: 0, clicks: 0, conversions: 0, spend_cents: 0 };
}
export async function accountStats(owner: string): Promise<Stats & { active_campaigns: number }> {
  const r = await rpc<(Stats & { active_campaigns: number })[]>("ad_account_stats", { _owner: owner });
  return r?.[0] ?? { impressions: 0, reach: 0, clicks: 0, conversions: 0, spend_cents: 0, active_campaigns: 0 };
}
export const estimateReach = (species: string | null) => rpc<number>("estimate_ad_reach", { _species: species ? [species] : [], _communities: [] });
