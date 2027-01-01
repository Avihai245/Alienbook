"use client";
// The people you follow who have a life in Every World walk the same streets, as the being they chose. Somebody who plays alone,
// or whose profile you may not see, never does: the server does not give them. They say nothing that they did not write.
import { getFollowList } from "@/lib/api";
import { readSave, type BeingKey } from "./data";
import { worldCard } from "./link";

export type Member = { handle: string; name: string; being: BeingKey; woman: boolean; karma: number; ships: number; home: string | null };
export const NEIGHBORS = 5;
/** A few of them, others every time. */
export async function neighbors(me: string, dice: () => number = Math.random): Promise<Member[]> {
  const page = await getFollowList(me, "following"), l = [...page.items]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(dice() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  const cards = await Promise.all(l.slice(0, 12).map(async (p): Promise<Member | null> => { const c = await worldCard(p.handle).catch(() => null); if (!c || c.hidden) return null; const s = readSave(JSON.stringify(c.save)); return { handle: p.handle, name: p.display_name, being: s.being, woman: s.woman, karma: s.karma, ships: s.ships.length, home: c.homes[0]?.name ?? null }; }));
  return cards.filter((m): m is Member => !!m).slice(0, NEIGHBORS);
}
