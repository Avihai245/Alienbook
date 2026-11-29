"use client";
// Business Manager data access. Every write is a SECURITY DEFINER RPC that checks the caller's role in
// the business; reads are RPCs or RLS-scoped tables. Nothing here can grant balance, approval or status.
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw toAppError(error);
  return data as T;
}

export type Role = "owner" | "admin" | "advertiser" | "analyst" | "finance";
export const ROLES: { key: Role; label: string; can: string }[] = [
  { key: "owner", label: "Owner", can: "Everything, including other owners" },
  { key: "admin", label: "Admin", can: "Campaigns, billing and team (not owners)" },
  { key: "advertiser", label: "Advertiser", can: "Create and manage campaigns, ads and audiences" },
  { key: "analyst", label: "Analyst", can: "View campaigns and results" },
  { key: "finance", label: "Finance", can: "View results; manage billing, invoices and the spend cap" },
];
export type Caps = { manage_ads: boolean; billing_view: boolean; billing_manage: boolean; team: boolean; business: boolean; owner: boolean };
export type Mini = { id: string; handle: string; display_name: string; avatar_url: string | null; species: string | null; aura_color: string | null; is_demo: boolean };

export type BusinessCtx = {
  business: { id: string; name: string; status: "active" | "suspended" | "closed"; status_reason: string | null; created_at: string;
    legal_name?: string | null; billing_email?: string | null; billing_address?: string | null; country?: string | null; tax_id?: string | null };
  role: Role; caps: Caps; ads_live: boolean; currency: string; has_funds: boolean;
  account: { balance_cents: number; available_cents: number; spend_cap_cents: number | null; spent_cents: number } | null;
  counts: { campaigns: number; on: number; paused: number; draft: number };
  ads: { pending: number; rejected: number };
  limits: { min_cpm_cents: number; min_cpc_cents: number; frequency_cap: number };
};
export type MyBusinesses = {
  businesses: { id: string; name: string; status: string; role: Role; created_at: string }[];
  invitations: { id: string; business: { id: string; name: string }; role: Role; invited_by: Mini | null; created_at: string }[];
  ads_live: boolean;
};

export type Objective = "awareness" | "traffic";
export type Delivery = "draft" | "paused" | "ended" | "in_review" | "rejected" | "no_ads" | "completed" | "scheduled" | "no_funds" | "spend_cap"
  | "daily_budget" | "not_serving" | "delivering" | "business_suspended" | "business_closed";
export type Campaign = {
  id: string; name: string; objective: Objective | string; status: "draft" | "active" | "paused" | "ended"; delivery: Delivery;
  daily_budget_cents: number; lifetime_budget_cents: number; bid_cents: number; billing_event: "impression" | "click";
  start_date: string | null; end_date: string | null; created_at: string; updated_at: string;
  impressions: number; reach: number; clicks: number; spend_cents: number; spend_today_cents: number;
  ads: { total: number; approved: number; pending: number; rejected: number; draft: number };
};
export type Targeting = { species: string[]; communities: string[]; hashtags: string[]; locations: string[] };
export const EMPTY_TARGETING: Targeting = { species: [], communities: [], hashtags: [], locations: [] };
export type Ad = {
  id: string; headline: string; body: string | null; media_url: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null;
  review_status: "draft" | "pending" | "approved" | "rejected"; rejection_reason: string | null; reviewed_at: string | null; submitted_at: string | null;
  status: "active" | "archived"; created_at: string; impressions: number; clicks: number; spend_cents: number;
};
export type CampaignDetail = {
  business_id: string; campaign: Campaign;
  targeting: { species: string[]; hashtags: string[]; locations: string[]; communities: { id: string; name: string; slug: string }[] } | null;
  ads: Ad[];
};
export type DayPoint = { day: string; impressions: number; reach: number; clicks: number; spend_cents: number };
export type Audience = { id: string; name: string; species: string[]; communities: string[]; hashtags: string[]; locations: string[]; updated_at: string };
export type AdDraft = { headline: string; body: string; url: string; cta_label: string; media_url: string | null };
export const CTA_LABELS = ["Learn more", "Shop now", "Sign up", "Visit", "Follow", "See more", "Join"] as const;

export type Billing = {
  currency: string; balance_cents: number; pending_cents: number; available_cents: number; spend_cap_cents: number | null; spent_cents: number;
  month_spend_cents: number; payment_provider_connected: boolean; can_manage: boolean; open_period: string;
  invoices: { id: string; number: string; period_start: string; period_end: string; charges_cents: number; refunds_cents: number; issued_at: string }[];
};
export type LedgerRow = { id: number; kind: "credit" | "charge" | "refund" | "adjustment"; amount_cents: number; balance_after_cents: number; campaign_id: string | null; description: string; created_at: string };
export type Invoice = {
  status: "open" | "issued"; number: string | null; issued_at: string | null; currency: string; period_start: string; period_end: string;
  opening_balance_cents: number; credits_cents: number; charges_cents: number; refunds_cents: number; adjustments_cents: number; closing_balance_cents: number;
  bill_to: { name?: string; legal_name?: string; billing_email?: string; billing_address?: string; country?: string; tax_id?: string };
  lines: { campaign_id: string | null; description: string; impressions: number; clicks: number; amount_cents: number }[];
};
export type Team = {
  members: { user: Mini | null; role: Role; created_at: string }[];
  invitations: { id: string; user: Mini | null; role: Role; invited_by: Mini | null; created_at: string }[];
};

// ── businesses & team ────────────────────────────────────────────────
export const myBusinesses = () => rpc<MyBusinesses>("my_businesses");
export const createBusiness = (name: string, details: Record<string, string>) => rpc<{ id: string }>("business_create", { _name: name, _details: details });
export const getBusiness = (id: string) => rpc<BusinessCtx>("business_get", { _business: id });
export const updateBusiness = (id: string, patch: Record<string, string>) => rpc<{ ok: boolean }>("business_update", { _business: id, _patch: patch });
export const getTeam = (id: string) => rpc<Team>("business_team", { _business: id });
export const invite = (id: string, handle: string, role: Role) => rpc<{ id: string }>("business_invite", { _business: id, _handle: handle, _role: role });
export const respondInvitation = (id: string, accept: boolean) => rpc<{ ok: boolean; business_id: string }>("business_invitation_respond", { _invitation: id, _accept: accept });
export const revokeInvitation = (id: string) => rpc<{ ok: boolean }>("business_invitation_revoke", { _invitation: id });
export const setMemberRole = (id: string, user: string, role: Role) => rpc<{ ok: boolean }>("business_member_set_role", { _business: id, _user: user, _role: role });
export const removeMember = (id: string, user: string) => rpc<{ ok: boolean }>("business_member_remove", { _business: id, _user: user });

// ── campaigns, ads, audiences ────────────────────────────────────────
export const listCampaigns = (id: string) => rpc<Campaign[]>("business_campaigns", { _business: id });
export const getCampaign = (id: string) => rpc<CampaignDetail>("ad_campaign_get", { _campaign: id });
export type CampaignInput = { name: string; objective: Objective; daily_budget_cents: number; lifetime_budget_cents: number; bid_cents: number; start_date: string | null; end_date: string | null; targeting: Targeting };
export const saveCampaign = (business: string, campaign: string | null, data: CampaignInput) =>
  rpc<{ id: string }>("ad_campaign_save", { _business: business, _campaign: campaign, _data: data });
export const saveAd = (campaign: string, ad: string | null, d: AdDraft) =>
  rpc<{ id: string; review_status: Ad["review_status"] }>("ad_save", { _campaign: campaign, _ad: ad, _data: d });
export const archiveAd = (ad: string) => rpc<{ ok: boolean }>("ad_archive", { _ad: ad });
export const submitCampaign = (id: string) => rpc<{ ok: boolean; status: string; submitted: number; serving: boolean }>("ad_submit_for_review", { _campaign: id });
export const setPaused = (id: string, paused: boolean) => rpc<{ ok: boolean; status: string }>("ad_set_paused", { _campaign: id, _paused: paused });
export const deleteCampaign = (id: string) => rpc<{ ok: boolean; deleted: boolean }>("ad_campaign_delete", { _campaign: id });
export const insights = (business: string, campaign: string | null, days: number) =>
  rpc<{ days: number; series: DayPoint[] }>("business_insights", { _business: business, _campaign: campaign, _days: days });
/** `reach` is rounded to 10; below `minimum` (ads.min_audience) it is withheld (null) and `below_minimum` is set. */
export type ReachEstimateResult = { reach: number | null; total: number; below_minimum?: boolean; minimum?: number };
export const estimateReach = (business: string, t: Targeting) => rpc<ReachEstimateResult>("ad_estimate_reach", { _business: business, _targeting: t });
export async function listAudiences(business: string): Promise<Audience[]> {
  const { data, error } = await supabase().from("ad_audiences").select("id,name,species,communities,hashtags,locations,updated_at").eq("business_id", business).order("name");
  if (error) throw toAppError(error);
  return (data ?? []) as Audience[];
}
export const saveAudience = (business: string, id: string | null, name: string, t: Targeting) =>
  rpc<{ id: string }>("ad_audience_save", { _business: business, _audience: id, _name: name, _targeting: t });
export const deleteAudience = (id: string) => rpc<{ ok: boolean }>("ad_audience_delete", { _audience: id });
export async function communityNames(ids: string[]): Promise<{ id: string; name: string }[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase().from("communities").select("id,name").in("id", ids);
  if (error) throw toAppError(error);
  return (data ?? []) as { id: string; name: string }[];
}
export const searchCommunities = (q: string) =>
  rpc<{ items: { id: string; name: string; member_count: number; visibility: string }[] }>("list_communities", { _tab: "trending", _q: q || null, _limit: 8 })
    .then((r) => (r.items ?? []).filter((c) => c.visibility !== "private"));

// ── billing ──────────────────────────────────────────────────────────
export const getBilling = (id: string) => rpc<Billing>("business_billing", { _business: id });
export const setSpendCap = (id: string, cents: number | null) => rpc<{ ok: boolean }>("business_set_spend_cap", { _business: id, _cents: cents });
export const getInvoice = (id: string, period: string) => rpc<Invoice>("business_invoice", { _business: id, _period: period });
export async function listLedger(business: string, beforeId: number | null, limit = 30): Promise<LedgerRow[]> {
  let q = supabase().from("ad_ledger").select("id,kind,amount_cents,balance_after_cents,campaign_id,description,created_at").eq("business_id", business).order("id", { ascending: false }).limit(limit);
  if (beforeId != null) q = q.lt("id", beforeId);
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return (data ?? []) as LedgerRow[];
}

// ── sponsored cards in the feed (viewer side) ────────────────────────
export type FeedAd = { ad_id: string; campaign_id: string; advertiser: string; headline: string; body: string | null; media_url: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null };
export const getFeedAds = (limit: number, exclude: string[] = []) => rpc<FeedAd[]>("get_feed_ads", { _limit: limit, _exclude: exclude });
export const recordImpression = (ad: string) => rpc<boolean>("record_ad_impression", { _ad: ad });
export const recordClick = (ad: string) => rpc<{ ok: boolean; counted?: boolean }>("record_ad_click", { _ad: ad });
export const hideAd = (ad: string) => rpc<{ ok: boolean }>("ad_hide", { _ad: ad });
export const whyAd = (ad: string) => rpc<{ advertiser: string; reasons: string[] }>("ad_why", { _ad: ad });
export const reportAd = (ad: string, reason: string, details: string | null) => rpc<{ ok: boolean }>("ad_report", { _ad: ad, _reason: reason, _details: details });
