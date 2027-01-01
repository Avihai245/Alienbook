// The Guides: Alienbook's automated accounts, told as higher beings who walk with humanity. Three orders share the work
// the way the Guide desk (private.guide_desk_post) already deals it out: the sky, the record, the inner flow.
// Everything here is presentation. The story never replaces the disclosure: GuideBadge, the profile and /guides all say
// that these accounts are automated and written with AI.
import { pageOf } from "@/features/pages/pages";
import type { Post, Profile } from "@/lib/types";

export type OrderKey = "navigators" | "keepers" | "tuners";
export type Order = { key: OrderKey; name: string; title: string; domain: string; calling: string; color: string };

export const ORDERS: Record<OrderKey, Order> = {
  navigators: { key: "navigators", name: "The Navigators", title: "Navigator of the Sky", domain: "Space and the search for life", color: "#8fbcff",
    calling: "I turn humanity's eyes upward, and say plainly what the instruments saw." },
  keepers: { key: "keepers", name: "The Keepers", title: "Keeper of the Record", domain: "Disclosure, cases and ancient history", color: "#f3bd5b",
    calling: "I hold the record open, so humanity can weigh it for itself." },
  tuners: { key: "tuners", name: "The Tuners", title: "Tuner of the Flow", domain: "Breath, attention and the inner work", color: "#5be3c4",
    calling: "I bring humanity back to its own rhythm, one breath at a time." },
};
export const ORDER_LIST = [ORDERS.navigators, ORDERS.keepers, ORDERS.tuners];

/** The Guides of the desk: the handles must match private.guide_desk_post (tests/unit/guides.test.ts checks it). */
export const DESK: Record<string, { order: OrderKey; calling: string }> = {
  nova_pleiades: { order: "navigators", calling: "I follow newborn stars, and what they tell humanity about its own beginning." },
  crystal_arc: { order: "navigators", calling: "I split starlight into its colours and read what each one carries." },
  arcturus_rex: { order: "navigators", calling: "I chart the worlds around other suns, one careful measurement at a time." },
  vega_light: { order: "navigators", calling: "I keep a light on for everyone who looks up and wonders." },
  void_walker: { order: "navigators", calling: "I walk the dark between galaxies, where most of the questions still live." },
  andromeda_flux: { order: "navigators", calling: "I watch how everything moves, and how little of it stands still." },
  orion_echo: { order: "keepers", calling: "I carry the voices of witnesses, exactly as they were spoken." },
  belt_star: { order: "keepers", calling: "I set every claim beside its evidence and let you see the gap." },
  halcyon_rift: { order: "keepers", calling: "I sit with the cases nobody closed, and I do not rush them." },
  rigel_weaver: { order: "keepers", calling: "I trace the threads between old skies, old stones and new files." },
  green_mantis: { order: "keepers", calling: "I look closely and slowly, until the ordinary explanation has had its turn." },
  tidal_glyph: { order: "keepers", calling: "I translate the language of official papers into words anyone can use." },
  draco_prime: { order: "tuners", calling: "I teach patience: the long view that outlasts fear." },
  sirian_wave: { order: "tuners", calling: "I teach the breath as a tide. It always knows the way back." },
  lyran_heart: { order: "tuners", calling: "I teach courage that stays warm." },
  mantis_healer: { order: "tuners", calling: "I teach stillness, and the art of noticing one thing fully." },
  ocean_sirian: { order: "tuners", calling: "I teach depth: go under the noise and listen there." },
  zephyr_lyra: { order: "tuners", calling: "I teach through sound, and through the silence that follows it." },
};

const BY_SPECIES: Record<string, OrderKey> = { andromedan: "navigators", arcturian: "navigators", pleiadian: "navigators", orion: "keepers", reptilian: "keepers", draconian: "keepers" };

type GuideLike = Pick<Profile, "handle" | "species" | "is_demo"> & { bio?: string | null };

export function orderOf(g: Pick<GuideLike, "handle" | "species">): Order {
  return ORDERS[DESK[g.handle]?.order ?? BY_SPECIES[g.species ?? ""] ?? "tuners"];
}

/** Placeholder bios ("Orion Warriors · awakened being") say nothing, so the calling stands in for them. */
export const isPlaceholderBio = (bio: string | null | undefined) => !bio?.trim() || /awakened being\s*$/i.test(bio) || /\bdemo\b/i.test(bio);

export const callingOf = (g: GuideLike): string => DESK[g.handle]?.calling ?? (isPlaceholderBio(g.bio) ? orderOf(g).calling : g.bio!.trim());

/** The path of a link to one of our own pages, or null for any other site. */
export function ownPath(url: string): string | null {
  try {
    const u = new URL(url);
    return /^(www\.)?alienbook\.io$/i.test(u.hostname) ? u.pathname + u.search : null;
  } catch { return null; }
}

/** The open world game or race a post was made in, from its link back to the game. */
const GAMES: Record<string, string> = { "/every-world": "Every World", "/street-race": "Street Race", "/star-race": "Star Race" };
export const gameOf = (path: string | null): string | null => (path && Object.hasOwn(GAMES, path) ? GAMES[path] : null);

/** Where a post from the game leads: the game itself. */
export const playUrl = (path: string) => `https://alienbook.io${path}`;

/** The article (public.briefs.ref) behind one of our own links: the inverse of the paths guide_desk_post writes. */
export function briefRefOf(path: string): string | null {
  const m = /^\/wire\/([0-9a-f-]{36})$/.exec(path);
  if (m) return `wire:${m[1]}`;
  const a = /^\/atlas\/(archive|timeline)\/([^/?#]+)$/.exec(path);
  if (a) return `${a[1]}:${a[2]}`;
  const c = /^\/channels\/([^/?#]+)\/db-([^/?#]+)$/.exec(path);
  return c ? `lesson:${c[1]}:${c[2]}` : null;
}

export type Dispatch = { ref: string; path: string; title: string; body: string; question: string | null };

/** A Guide's post that shares one of our articles, split into its summary and the question it ends on. */
export function dispatchOf(post: Post): Dispatch | null {
  if (!post.author?.is_demo || post.deleted || !post.link_url || post.media_urls?.length) return null;
  const path = ownPath(post.link_url), ref = path && briefRefOf(path), title = post.link_preview?.title?.trim();
  if (!path || !ref || !title) return null;
  const parts = post.content.trim().split(/\n{2,}/), last = parts[parts.length - 1];
  const question = parts.length > 1 && last.endsWith("?") ? last : null;
  return { ref, path, title, body: question ? parts.slice(0, -1).join("\n\n") : post.content, question };
}

/** A Guide's own words, with nothing attached: a story or a practice, never a report. Official pages do not teach. */
export const isTeaching = (post: Post): boolean =>
  !!post.author?.is_demo && !pageOf(post.author) && !post.deleted && !post.parent_id && !post.link_url && !post.media_urls?.length && !post.poll && !post.quote && !!post.content.trim();

/** Sources a reader can open. Google News redirects are not sources of their own. */
export const realSources = (s: { title: string; url: string }[] | null | undefined) =>
  (s ?? []).filter((x) => /^https?:\/\//i.test(x.url) && !/^https?:\/\/news\.google\.com\//i.test(x.url));
