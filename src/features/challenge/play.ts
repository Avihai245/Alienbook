// The way from a post into what it shows: the game its film or picture was made in, with the score to beat.
import { gameOf, ownPath } from "@/features/guides/guides";
import { GAME_BY_KEY, formatScore } from "@/features/extras/games/catalog";
import { readScore } from "./challenge";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The post a player came from, out of the address. */
export const readFrom = (v: string | string[] | null | undefined): string | undefined => (typeof v === "string" && ID.test(v) ? v : undefined);

export function playOf(link: string | null | undefined, postId?: string): { href: string; label: string } | null {
  const path = link ? ownPath(link) : null; if (!path) return null;
  const href = postId ? `${path}${path.includes("?") ? "&" : "?"}from=${postId}` : path;
  const m = /^\/challenge\/([a-z0-9_]+)\/(\d+)$/.exec(path), g = m ? GAME_BY_KEY.get(m[1]) : undefined, score = g ? readScore(g, m![2]) : null;
  if (g && score != null) return { href, label: `Beat ${formatScore(g, score)} in ${g.name}` };
  const world = gameOf(path);
  return world ? { href, label: `Play ${world}` } : null;
}
