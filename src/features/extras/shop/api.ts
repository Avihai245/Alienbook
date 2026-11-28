"use client";
import { supabase } from "@/lib/supabase/client";
import { toAppError } from "@/lib/errors";
import { rpc } from "@/features/extras/shared/api";

export type SpaceItem = { id: string; name: string; category: string; rarity: "common" | "rare" | "epic" | "legendary" | "mythic"; credit_price: number; emoji: string | null; description: string | null; sort: number };
export type OwnedItem = { item_id: string; acquired_at: string };

export async function listSpaceItems(): Promise<SpaceItem[]> {
  const { data, error } = await supabase().from("space_items").select("id,name,category,rarity,credit_price,emoji,description,sort").eq("is_active", true).order("sort").order("credit_price");
  if (error) throw toAppError(error);
  return (data ?? []) as SpaceItem[];
}

/** Own inventory only (RLS: inventory owner read). */
export async function listMyInventory(): Promise<OwnedItem[]> {
  const { data, error } = await supabase().from("user_inventory").select("item_id,acquired_at").order("acquired_at", { ascending: false });
  if (error) throw toAppError(error);
  return (data ?? []) as OwnedItem[];
}

export type PurchaseResult = { ok: boolean; balance?: number; already_owned?: boolean; error?: "not_authenticated" | "item_not_found" | "item_inactive" | "insufficient_credits" };
/** Existing atomic Starseeds purchase (deducts only when affordable, then records the item). */
export const purchaseSpaceItem = (id: string) => rpc<PurchaseResult>("purchase_space_item", { p_item_id: id });
