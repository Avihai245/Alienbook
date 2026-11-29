"use client";
// Staff side of Business / Ads. Every call is an admin_ads_* RPC that checks the staff role (and MFA)
// in the database and audits writes; nothing here is an authorization control.
import { supabase } from "@/lib/supabase/client";
import { toAppError, type AppError } from "@/lib/errors";
import type { MiniProfile } from "../types";
import type { Campaign } from "@/features/business/api";

export type AdsAdminError = AppError & { denied?: boolean };
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) {
    const e = toAppError(error) as AdsAdminError;
    const raw = error.message ?? "";
    if (/^mfa_required/.test(raw)) e.message = "Verify your second factor to use staff tools.";
    else if (error.code === "42501" && /^permission denied: this needs a staff role/i.test(raw)) e.denied = true;
    else if (error.code === "42501") e.message = raw.replace(/^permission denied:\s*/i, "").replace(/^./, (c) => c.toUpperCase());
    throw e;
  }
  return data as T;
}

export type ReviewStatus = "pending" | "approved" | "rejected";
export type ReviewAd = {
  id: string; headline: string; body: string | null; media_url: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null;
  review_status: ReviewStatus; rejection_reason: string | null; submitted_at: string | null; reviewed_at: string | null; reviewer: MiniProfile | null; submitter: MiniProfile | null;
  business: { id: string; name: string; status: string; is_test: boolean };
  campaign: { id: string; name: string; objective: string; status: string; daily_budget_cents: number; start_date: string | null; end_date: string | null };
  targeting: { species: string[]; hashtags: string[]; locations: string[]; communities: string[] } | null; open_reports: number;
};
export type ReviewQueue = { counts: Record<ReviewStatus, number>; items: ReviewAd[] };
export type AdminBusiness = {
  id: string; name: string; status: "active" | "suspended" | "closed"; status_reason: string | null; is_test: boolean; created_at: string; legal_name: string | null; country: string | null;
  owners: MiniProfile[]; members: number; balance_cents: number | null; available_cents: number | null; spent_cents: number | null; spend_cap_cents: number | null;
  campaigns: number; campaigns_on: number; ads_pending: number; billing_email?: string | null; billing_address?: string | null; tax_id?: string | null;
};
export type AdminLedgerRow = { id: number; kind: string; amount_cents: number; balance_after_cents: number; description: string; created_at: string; by: MiniProfile | null };
export type AdminBusinessDetail = {
  business: AdminBusiness; team: { user: MiniProfile | null; role: string; created_at: string }[]; campaigns: Campaign[]; ledger: AdminLedgerRow[] | null; can: { credit: boolean; suspend: boolean };
};
export type AdminCampaign = Campaign & { business: { id: string; name: string; is_test: boolean } };
export type AdReport = {
  id: string; reason: string; details: string | null; status: string; created_at: string; reporter: MiniProfile | null; resolution_note: string | null;
  ad: { id: string; headline: string; body: string | null; media_url: string | null; cta_label: string | null; destination_url: string | null; in_app_target: string | null; review_status: string };
  business: { id: string; name: string };
};
export type Revenue = {
  from: string; to: string; currency: string; payment_provider_connected: boolean;
  series: { day: string; spend_cents: number; impressions: number; clicks: number }[];
  by_business: { id: string; name: string; is_test: boolean; status: string; spend_cents: number; impressions: number; clicks: number }[];
  ledger: { credits_cents: number; charges_cents: number; refunds_cents: number; adjustments_cents: number };
  refunds: { id: number; business: { id: string; name: string }; amount_cents: number; description: string; created_at: string }[];
  outstanding: { balance_cents: number; unbilled_cents: number; accounts_with_balance: number };
};

export const reviewQueue = (status: ReviewStatus, offset = 0) => rpc<ReviewQueue>("admin_ads_review_queue", { _status: status, _limit: 30, _offset: offset });
export const reviewDecide = (ad: string, decision: "approved" | "rejected", reason: string | null) =>
  rpc<{ ok: boolean }>("admin_ads_review_decide", { _ad: ad, _decision: decision, _reason: reason });
export const listBusinesses = (q: string, status: string | null, offset = 0) =>
  rpc<{ total: number; items: AdminBusiness[] }>("admin_ads_businesses", { _q: q || null, _status: status, _include_test: true, _limit: 30, _offset: offset });
export const getBusiness = (id: string) => rpc<AdminBusinessDetail>("admin_ads_business", { _id: id });
export const setBusinessStatus = (id: string, status: "active" | "suspended" | "closed", reason: string | null) =>
  rpc<{ ok: boolean }>("admin_ads_set_business_status", { _id: id, _status: status, _reason: reason });
export const adjustBalance = (business: string, kind: "credit" | "refund" | "adjustment", amountCents: number, reason: string) =>
  rpc<{ ok: boolean; balance_cents: number }>("admin_ads_adjust_balance", { _business: business, _kind: kind, _amount_cents: amountCents, _reason: reason });
export const listCampaigns = (filter: string, offset = 0) => rpc<{ total: number; items: AdminCampaign[] }>("admin_ads_campaigns", { _filter: filter, _limit: 50, _offset: offset });
export const listReports = (status: string) => rpc<AdReport[]>("admin_ads_reports", { _status: status, _limit: 50 });
export const resolveReport = (id: string, action: "dismiss" | "reject_ad", note: string | null) => rpc<{ ok: boolean }>("admin_ads_report_resolve", { _id: id, _action: action, _note: note });
export const revenue = (from: string | null, to: string | null, includeTest: boolean) => rpc<Revenue>("admin_ads_revenue", { _from: from, _to: to, _include_test: includeTest });
