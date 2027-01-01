"use client";
// Today's headlines from the Wire, for the big screens in town and the phone in the game. Real stories only, newest first.
import { supabase } from "@/lib/supabase/client";
import { isSoft } from "@/features/wire/soft";

export type Headline = { id: string; title: string };
let once: Promise<Headline[]> | null = null;

async function load(): Promise<Headline[]> {
  const sb = supabase(), { data, error } = await sb.from("briefs").select("ref,title").eq("kind", "wire").eq("status", "done").order("created_at", { ascending: false }).limit(24);
  if (error) throw error;
  const rows = ((data ?? []) as { ref: string; title: string }[]).map((r) => ({ id: r.ref.slice(5), title: r.title })).filter((r) => r.title && !isSoft(r.title));
  if (!rows.length) return [];
  // A story whose headline was taken off the Wire has no page any more: leave it out.
  const on = await sb.from("wire_items").select("id").in("id", rows.map((r) => r.id)); if (on.error) throw on.error;
  const ids = new Set(((on.data ?? []) as { id: string }[]).map((x) => x.id)); return rows.filter((r) => ids.has(r.id)).slice(0, 4);
}
export const headlines = (): Promise<Headline[]> => (once ??= load().catch(() => { once = null; return []; }));
