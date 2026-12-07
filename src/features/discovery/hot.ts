// Search helpers: hot headlines from the Wire and matches from the Atlas (lineages and the disclosure record).
import { supabase } from "@/lib/supabase/client";
import { DOSSIERS } from "@/features/atlas/dossiers";
import { TIMELINE } from "@/features/atlas/timeline";
import { SPECIES } from "@/features/species/species";

export type WireHit = { id: string; title: string; source: string };
export async function loadWireHits(): Promise<WireHit[]> {
  const { data } = await supabase().from("wire_items").select("id,title,source").order("published_at", { ascending: false }).limit(60);
  return (data ?? []) as WireHit[];
}

export function atlasHits(words: string[]): { href: string; title: string; sub: string }[] {
  const has = (t: string) => words.every((w) => t.toLowerCase().includes(w));
  const out: { href: string; title: string; sub: string }[] = [];
  for (const d of DOSSIERS) if (has(`${SPECIES[d.key].name} ${d.aka.join(" ")} ${d.home}`)) out.push({ href: `/atlas/${d.key}`, title: SPECIES[d.key].name, sub: `Atlas dossier · ${d.home}` });
  for (const e of TIMELINE) if (has(e.title)) out.push({ href: "/atlas/timeline", title: e.title, sub: `The Record · ${e.year}` });
  return out.slice(0, 3);
}
